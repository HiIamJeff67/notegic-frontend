import { invoke } from "@tauri-apps/api/core";

export const saveDownload = (fileName: string, contents: string) =>
  invoke<string>("save_download", { fileName, contents });
