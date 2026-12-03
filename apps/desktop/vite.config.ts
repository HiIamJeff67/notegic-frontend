import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const desktopRoot = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(({ mode }) => {
  const applicationVersion = loadEnv(
    mode,
    desktopRoot,
    ""
  ).VITE_APPLICATION_VERSION;
  const wdioAlias =
    process.env.VITE_WDIO === "true"
      ? {}
      : {
          "@wdio/tauri-plugin": path.resolve(
            desktopRoot,
            "src/wdioPlugin.stub.ts"
          ),
        };
  const e2eAliases =
    process.env.NOTEGIC_DESKTOP_E2E === "true"
      ? {
          "@tauri-apps/plugin-http": path.resolve(
            desktopRoot,
            "test/e2e/nativeHttp.fixture.ts"
          ),
        }
      : {};
  const e2ePlugins: Plugin[] =
    process.env.NOTEGIC_DESKTOP_E2E === "true"
      ? [
          {
            name: "desktop-e2e-native-http",
            configureServer(server) {
              server.middlewares.use(async (request, response, next) => {
                if (request.method !== "POST" || request.url !== "/request")
                  return next();

                try {
                  const configuredOrigin =
                    server.config.define[
                      "import.meta.env.VITE_API_DOMAIN_URL"
                    ] ?? server.config.env.VITE_API_DOMAIN_URL;
                  const apiOrigin = new URL(
                    typeof configuredOrigin === "string" &&
                      configuredOrigin.startsWith('"')
                      ? JSON.parse(configuredOrigin)
                      : configuredOrigin
                  ).origin;
                  const metadata = JSON.parse(
                    String(request.headers["x-notegic-request"] ?? "null")
                  ) as {
                    url?: string;
                    method?: string;
                    headers?: Record<string, string>;
                  };
                  const url = new URL(metadata.url ?? "");
                  const isSignedObjectStorageRequest =
                    metadata.method === "GET" &&
                    url.searchParams.has("X-Amz-Signature") &&
                    ((url.protocol === "https:" &&
                      url.hostname.endsWith(".r2.cloudflarestorage.com")) ||
                      (url.protocol === "http:" &&
                        ["localhost", "127.0.0.1"].includes(url.hostname) &&
                        url.port === "9000"));
                  const trustedOrigin =
                    url.origin === apiOrigin ||
                    url.origin === "https://realtime.notegic.com" ||
                    isSignedObjectStorageRequest;
                  const allowedHeaders = new Set([
                    "accept",
                    "authorization",
                    "content-type",
                    "user-agent",
                    "idempotency-key",
                    "x-turnstile-token",
                  ]);
                  const headers = new Headers();

                  for (const [name, value] of Object.entries(
                    metadata.headers ?? {}
                  )) {
                    if (
                      !allowedHeaders.has(name.toLowerCase()) ||
                      (isSignedObjectStorageRequest &&
                        name.toLowerCase() !== "accept")
                    )
                      throw new TypeError("Unsupported request header");

                    headers.set(name, value);
                  }

                  if (
                    !trustedOrigin ||
                    !["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(
                      metadata.method ?? ""
                    )
                  )
                    throw new TypeError("Untrusted request destination");

                  const chunks: Buffer[] = [];

                  for await (const chunk of request)
                    chunks.push(Buffer.from(chunk as Buffer));

                  const body = Buffer.concat(chunks);
                  const upstream = await fetch(url, {
                    method: metadata.method,
                    headers,
                    ...(body.length > 0 ? { body } : {}),
                    credentials: "omit",
                    redirect: "error",
                    signal: AbortSignal.timeout(30_000),
                  });
                  response.statusCode = upstream.status;

                  for (const key of ["content-type", "retry-after"]) {
                    const value = upstream.headers.get(key);

                    if (value !== null) response.setHeader(key, value);
                  }

                  response.end(Buffer.from(await upstream.arrayBuffer()));
                } catch {
                  response.writeHead(502, {
                    "X-Notegic-Transport-Error": "1",
                  });
                  response.end();
                }
              });
            },
          },
        ]
      : [];

  return {
    clearScreen: false,
    plugins: [react(), tailwindcss(), ...e2ePlugins],
    define: {
      "process.env.NOTEGIC_VITE_MODE": JSON.stringify(
        mode === "production" ? "production" : "development"
      ),
      "import.meta.env.VITE_APPLICATION_VERSION":
        JSON.stringify(applicationVersion),
    },
    resolve: {
      tsconfigPaths: true,
      alias: {
        "@assets": path.resolve(desktopRoot, "../../packages/assets"),
        "@api": path.resolve(desktopRoot, "../../packages/api"),
        "@hooks": path.resolve(desktopRoot, "../../packages/hooks"),
        "@i18n": path.resolve(desktopRoot, "../../packages/i18n"),
        "@lib": path.resolve(desktopRoot, "../../packages/lib"),
        "@ui": path.resolve(desktopRoot, "../../packages/ui"),
        "@sidecar": path.resolve(desktopRoot, "sidecars/driver"),
        "@packages/styles": path.resolve(
          desktopRoot,
          "../../packages/ui/styles"
        ),
        ...wdioAlias,
        ...e2eAliases,
      },
    },
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: "ws",
            host,
            port: 1421,
          }
        : undefined,
      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
  };
});
