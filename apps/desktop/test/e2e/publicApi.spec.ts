import { readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const placeholderId = "00000000-0000-4000-8000-000000000001";

const requestValue = new Proxy(
  {},
  {
    get: (_target, key) => {
      if (typeof key !== "string") return undefined;
      if (key === "isDeleted" || key === "areDeleted") return false;
      if (key === "from" || key === "to" || key.endsWith("At")) {
        return "2026-01-01T00:00:00.000Z";
      }
      if (key.endsWith("Ids") || key.endsWith("ids")) return [placeholderId];
      return placeholderId;
    },
  }
);

const probeRequest = {
  header: {
    userAgent: "notegic-desktop-probe",
    idempotencyKey: placeholderId,
    turnstileToken: "probe",
    csrfToken: "",
  },
  param: requestValue,
  body: requestValue,
};

type ProbeCall = {
  name: string;
  url: string;
  method: string;
  status: number;
  json: boolean;
  credentials: string | undefined;
  cookie: string | null;
  csrf: string | null;
};

test("desktop functions reach the production API without a browser session", async () => {
  const token = "desktop-probe-fixture";
  const sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(desktopRoot, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: token,
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error("probe sidecar did not start")),
      20_000
    );
    sidecar.stdout.on("data", chunk => {
      output += String(chunk);
      const match = /port (\d+)/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    sidecar.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    sidecar.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("probe sidecar exited"));
    });
  });
  const vite: ViteDevServer = await createServer({
    root: desktopRoot,
    configFile: path.join(desktopRoot, "vite.config.ts"),
    mode: "production",
    envDir: desktopRoot,
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
    plugins: [
      {
        name: "desktop-native-probe",
        enforce: "pre",
        resolveId(source) {
          if (
            source.endsWith("/sidecar.invocation") ||
            source.endsWith("/sidecar.invocation.ts")
          )
            return "\0desktop-native-probe";
        },
        load(id) {
          if (id === "\0desktop-native-probe")
            return `export const sidecarSession=async()=>(${JSON.stringify({ port, token })});`;
        },
      },
    ],
  });
  const calls: ProbeCall[] = [];
  const errors: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const metadata = JSON.parse(
      new Headers(init?.headers).get("X-Notegic-Request") ?? "{}"
    );
    const headers = new Headers(metadata.headers);
    calls.push({
      name: "",
      url: metadata.url ?? String(input),
      method: metadata.method ?? init?.method ?? "GET",
      status: response.status,
      json: (response.headers.get("content-type") ?? "").includes("json"),
      credentials: init?.credentials,
      cookie: headers.get("Cookie"),
      csrf: headers.get("X-CSRF-Token"),
    });
    return response;
  };

  try {
    const files = readdirSync(
      path.join(desktopRoot, "src/api/functions")
    ).filter(file => file.endsWith(".function.ts"));
    for (const file of files) {
      const loaded = await vite.ssrLoadModule(
        path.join(desktopRoot, "src/api/functions", file)
      );
      for (const [name, value] of Object.entries(loaded)) {
        if (typeof value !== "function") continue;
        if (name === "HasAuthCookies") {
          expect(value()).toBe(false);
          continue;
        }
        const before = calls.length;
        try {
          await value(probeRequest);
        } catch (error) {
          if (!calls[before]) {
            errors.push(
              `${file} ${name}: ${error instanceof Error ? error.message : String(error)}`
            );
          }
        }
        const call = calls[before];
        if (call) call.name = `${file} ${name}`;
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    await vite.close();
    sidecar.kill();
    if (sidecar.exitCode === null)
      await new Promise<void>(resolve => sidecar.once("exit", () => resolve()));
  }

  const failures = calls.flatMap(call => {
    let host = "";
    try {
      host = new URL(call.url).host;
    } catch {
      host = call.url;
    }
    const apiHost =
      host === "client.notegic.com" || host === "realtime.notegic.com";
    const safe =
      call.credentials === "omit" && call.cookie === null && call.csrf === null;
    const answered = call.status > 0 && call.status < 500;
    const wrote = call.method !== "GET" && call.status < 400;
    const reached = apiHost && safe && answered && !wrote;
    return reached
      ? []
      : [`${call.name} ${call.method} ${call.status} ${host}`];
  });

  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
  expect(calls.length).toBeGreaterThan(100);
});
