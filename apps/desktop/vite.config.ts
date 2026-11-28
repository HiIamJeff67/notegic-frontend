import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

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

  return {
    clearScreen: false,
    plugins: [react(), tailwindcss()],
    define: {
      "process.env.NOTEGIC_VITE_MODE": JSON.stringify(
        mode === "production" ? "production" : "development"
      ),
      "import.meta.env.VITE_APPLICATION_VERSION":
        JSON.stringify(applicationVersion),
    },
    resolve: {
      alias: {
        "@": path.resolve(desktopRoot, "src"),
        "@assets": path.resolve(desktopRoot, "assets"),
        "@widgets": path.resolve(desktopRoot, "src/components/widgets"),
        "@packages/api": path.resolve(desktopRoot, "../../packages/api"),
        "@packages/components": path.resolve(desktopRoot, "../../packages/ui"),
        "@packages/hooks": path.resolve(desktopRoot, "../../packages/hooks"),
        "@packages/i18n": path.resolve(desktopRoot, "../../packages/i18n"),
        "@packages/lib": path.resolve(desktopRoot, "../../packages/lib"),
        "@packages/reducers": path.resolve(
          desktopRoot,
          "../../packages/lib/reducers"
        ),
        "@packages/styles": path.resolve(
          desktopRoot,
          "../../packages/ui/styles"
        ),
        "@packages/types": path.resolve(
          desktopRoot,
          "../../packages/lib/types"
        ),
        ...wdioAlias,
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
