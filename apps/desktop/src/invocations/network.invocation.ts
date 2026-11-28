import { invoke } from "@tauri-apps/api/core";

export const readNetworkOnline = async () => {
  const native = await invoke<boolean | null>("network_status");

  return native ?? navigator.onLine !== false;
};
