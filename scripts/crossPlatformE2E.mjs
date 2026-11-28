import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const desktop = resolve(root, "apps/desktop");
const localEnvFile = resolve(root, "test/.env.local");

if (existsSync(localEnvFile)) process.loadEnvFile(localEnvFile);

const apiBaseURL = process.env.CROSS_PLATFORM_E2E_API_BASE_URL;
const accountEmail = process.env.CROSS_PLATFORM_E2E_ACCOUNT_EMAIL;
const accountPassword = process.env.CROSS_PLATFORM_E2E_ACCOUNT_PASSWORD;

if (process.platform !== "darwin") {
  throw new Error("Cross-platform E2E currently requires macOS.");
}

if (
  process.env.CROSS_PLATFORM_E2E_CONFIRM_PRODUCTION_WRITES !==
  "I_HAVE_A_DEDICATED_PRODUCTION_TEST_ACCOUNT"
) {
  throw new Error(
    "Set CROSS_PLATFORM_E2E_CONFIRM_PRODUCTION_WRITES only for a dedicated production test account."
  );
}

if (!apiBaseURL || !accountEmail || !accountPassword) {
  throw new Error(
    "Set CROSS_PLATFORM_E2E_API_BASE_URL, CROSS_PLATFORM_E2E_ACCOUNT_EMAIL and CROSS_PLATFORM_E2E_ACCOUNT_PASSWORD."
  );
}

const apiURL = new URL(apiBaseURL);

if (apiURL.origin !== "https://api.notegic.com" || apiURL.pathname !== "/v1") {
  throw new Error(
    "CROSS_PLATFORM_E2E_API_BASE_URL must be https://api.notegic.com/v1."
  );
}

const env = {
  ...process.env,
  VITE_API_DOMAIN_URL: apiURL.origin,
  VITE_API_BASE_PATH: apiURL.pathname.replace(/^\/+|\/+$/g, ""),
  VITE_WDIO: "true",
};

const run = (command, args, cwd) => {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run(
  resolve(root, "node_modules/.bin/tauri"),
  [
    "build",
    "--debug",
    "--no-bundle",
    "--features",
    "cross-platform-e2e",
    "--config",
    "src-tauri/tauri.e2e.conf.json",
  ],
  desktop
);

if (process.argv.includes("--prepare")) {
  run(resolve(desktop, "src-tauri/target/debug/notegic-desktop"), [], desktop);
  process.exit(0);
}

run(
  resolve(root, "node_modules/.bin/wdio"),
  ["run", "test/e2e/wdio.conf.ts"],
  root
);
