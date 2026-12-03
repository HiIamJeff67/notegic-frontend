import { invoke } from "@tauri-apps/api/core";
import { readNetworkOnline } from "@/invocations/network.invocation";

jest.mock("@tauri-apps/api/core", () => ({ invoke: jest.fn() }));

test.each([
  [null, true, true],
  [null, false, false],
  [false, true, false],
  [true, false, true],
])("uses native %s and browser %s as network status %s", async (native, browser, expected) => {
  jest.mocked(invoke).mockResolvedValueOnce(native);
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: browser },
  });
  await expect(readNetworkOnline()).resolves.toBe(expected);
});
