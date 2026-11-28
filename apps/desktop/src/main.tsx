import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { router } from "./router";
import "./i18n";
import "./styles.css";

if (import.meta.env.VITE_WDIO === "true") {
  await import("@wdio/tauri-plugin");
}

const root = document.querySelector("#root");
if (!root) {
  throw new Error("Missing desktop root");
}

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
