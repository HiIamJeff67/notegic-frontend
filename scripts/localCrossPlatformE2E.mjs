import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const host = "127.0.0.1";
const apiPort = 4176;
const webPort = 4175;
const apiOrigin = `http://${host}:${apiPort}`;
const apiURL = new URL(`${apiOrigin}/v1`);
const databaseDirectory = mkdtempSync(join(tmpdir(), "notegic-local-e2e-"));
const fakeApi = spawn(
  process.execPath,
  [resolve(root, "test/e2e/fakeApiServer.mjs")],
  { cwd: root, stdio: "inherit" }
);

const env = {
  ...process.env,
  VITE_API_DOMAIN_URL: apiURL.origin,
  VITE_API_BASE_PATH: apiURL.pathname.replace(/^\/+|\/+$/g, ""),
  VITE_REALTIME_WEBSOCKET_URL: `ws://${host}:${apiPort}`,
  VITE_APP_BASE_PATH: "/",
  VITE_WDIO: "true",
  NOTEGIC_E2E_DATABASE_PATH: join(databaseDirectory, "notegic.sqlite"),
};

if (
  apiURL.protocol !== "http:" ||
  apiURL.hostname !== host ||
  apiURL.pathname !== "/v1"
) {
  throw new Error("Local cross-platform E2E must use the loopback fake API.");
}

const run = (command, args, cwd, commandEnv) => {
  const result = spawnSync(command, args, {
    cwd,
    env: commandEnv,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} failed with exit code ${result.status ?? 1}.`);
  }
};

try {
  let apiReady = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (fakeApi.exitCode !== null)
      throw new Error("The local fake API failed to start.");
    try {
      const response = await fetch(`${apiOrigin}/__test/health`);
      apiReady = response.ok;
      if (apiReady) break;
    } catch {
      await delay(100);
    }
  }
  if (!apiReady) throw new Error("The local fake API did not become ready.");

  run(
    resolve(root, "node_modules/.bin/tauri"),
    [
      "build",
      "--debug",
      "--no-bundle",
      "--features",
      "cross-platform-e2e,local-fake-account-e2e",
      "--config",
      "src-tauri/tauri.local-e2e.conf.json",
    ],
    resolve(root, "apps/desktop"),
    env
  );
  run(
    resolve(root, "node_modules/.bin/wdio"),
    ["run", "test/e2e/wdio.conf.ts"],
    root,
    env
  );
} finally {
  fakeApi.kill("SIGTERM");
  await new Promise(resolvePromise => {
    if (fakeApi.exitCode !== null) return resolvePromise();
    fakeApi.once("exit", resolvePromise);
  });
  rmSync(databaseDirectory, { recursive: true, force: true });
}
