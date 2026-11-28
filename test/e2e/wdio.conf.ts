import { type ChildProcess, spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const apiBaseURL = process.env.CROSS_PLATFORM_E2E_API_BASE_URL;
const webPort = 4175;
const webURL = `http://127.0.0.1:${webPort}`;
const apiURL = apiBaseURL ? new URL(apiBaseURL) : undefined;
let webServer: ChildProcess | undefined;

export const config = {
  specs: [resolve(root, "test/e2e/crossPlatformSync.spec.ts")],
  outputDir: resolve(root, "test/e2e/logs"),
  maxInstances: 1,
  logLevel: "warn",
  framework: "mocha",
  reporters: ["spec"],
  services: [
    [
      "@wdio/tauri-service",
      {
        appBinaryPath: resolve(
          root,
          "apps/desktop/src-tauri/target/debug/notegic-desktop"
        ),
        driverProvider: "embedded",
        embeddedPort: 4445,
        startTimeout: 90_000,
        commandTimeout: 30_000,
        captureFrontendLogs: true,
        captureBackendLogs: true,
      },
    ],
  ],
  capabilities: [
    {
      browserName: "tauri",
      "tauri:options": {
        application: resolve(
          root,
          "apps/desktop/src-tauri/target/debug/notegic-desktop"
        ),
      },
    },
  ],
  mochaOpts: {
    timeout: 90_000,
  },
  onPrepare: async () => {
    if (!apiURL) throw new Error("Missing production API base URL");

    webServer = spawn(
      "npm",
      [
        "run",
        "dev",
        "--workspace",
        "@notegic/web",
        "--",
        "--host",
        "127.0.0.1",
        "--port",
        String(webPort),
        "--strictPort",
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          VITE_API_DOMAIN_URL: apiURL.origin,
          VITE_API_BASE_PATH: apiURL.pathname.replace(/^\/+|\/+$/g, ""),
          VITE_APP_BASE_PATH: "/",
          HOST: "127.0.0.1",
          PORT: String(webPort),
        },
        stdio: "inherit",
      }
    );

    const deadline = Date.now() + 120_000;

    while (Date.now() < deadline) {
      if (webServer.exitCode !== null) {
        throw new Error(`Web dev server exited with ${webServer.exitCode}`);
      }

      try {
        const response = await fetch(`${webURL}/login`);
        if (response.ok) return;
      } catch {
        // The Vite server is still starting.
      }

      await delay(250);
    }

    throw new Error("Web dev server did not become ready within 120 seconds");
  },
  onComplete: () => {
    webServer?.kill("SIGTERM");
  },
};
