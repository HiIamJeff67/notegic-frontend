jest.mock("@packages/lib/storage/localStorage", () => ({
  ...jest.requireActual("@packages/lib/storage/localStorage"),
  LocalStorage: {
    getItemByKey: jest.fn(),
  },
}));

import { isLocalPreferenceEnabled } from "@packages/lib/storage/localPreference";
import { LocalStorage } from "@packages/lib/storage/localStorage";

const getItemByKey = jest.mocked(LocalStorage.getItemByKey);

describe("local data policy", () => {
  beforeEach(() => {
    getItemByKey.mockReset();
    getItemByKey.mockReturnValue(null as never);
  });

  it("keeps local data features enabled when preferences are unavailable", () => {
    expect(isLocalPreferenceEnabled("localVault")).toBe(true);
    expect(isLocalPreferenceEnabled("offlineQueue")).toBe(true);
    expect(isLocalPreferenceEnabled("cacheAttachments")).toBe(true);
  });

  it("respects disabled local database and offline queue settings", () => {
    getItemByKey.mockReturnValue({
      localVault: false,
      offlineQueue: false,
      cacheAttachments: false,
    } as never);

    expect(isLocalPreferenceEnabled("localVault")).toBe(false);
    expect(isLocalPreferenceEnabled("offlineQueue")).toBe(false);
    expect(isLocalPreferenceEnabled("cacheAttachments")).toBe(false);
  });

  it("only disables the selected feature", () => {
    getItemByKey.mockReturnValue({ localVault: false } as never);

    expect(isLocalPreferenceEnabled("localVault")).toBe(false);
    expect(isLocalPreferenceEnabled("offlineQueue")).toBe(true);
    expect(isLocalPreferenceEnabled("cacheAttachments")).toBe(true);
  });
});
