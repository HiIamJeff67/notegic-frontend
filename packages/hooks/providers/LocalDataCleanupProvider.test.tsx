jest.mock("@lib/storage/localStorage", () => ({
  ...jest.requireActual("@lib/storage/localStorage"),
  LocalStorage: {
    getItemByKey: jest.fn(),
    setItem: jest.fn(() => true),
  },
}));
jest.mock("@api/local/recovery", () => ({
  RecoveryManager: { openRemoteCleanupRecovery: jest.fn() },
}));

import { RecoveryManager } from "@api/local/recovery";
import { LocalDataCleanupProvider } from "@hooks/providers/LocalDataCleanupProvider";
import { useLocalDataCleanup } from "@hooks/useLocalDataCleanup";
import { LocalStorage, LocalStorageKey } from "@lib/storage/localStorage";
import { renderToString } from "react-dom/server";

const getItemByKey = jest.mocked(LocalStorage.getItemByKey);
const setItem = jest.mocked(LocalStorage.setItem);
const openRemoteCleanupRecovery = jest.mocked(
  RecoveryManager.openRemoteCleanupRecovery
);
const cleanedAt = "2026-12-11T05:10:42.000Z";
const client = { select: jest.fn() };
const localDB = { ensureReady: jest.fn(), transitionDiagnostics: jest.fn() };

const renderCleanup = (configuredCleanedAt: string | undefined) => {
  let value: ReturnType<typeof useLocalDataCleanup> | undefined;
  const Probe = () => {
    value = useLocalDataCleanup();
    return null;
  };
  renderToString(
    <LocalDataCleanupProvider cleanedAt={configuredCleanedAt}>
      <Probe />
    </LocalDataCleanupProvider>
  );
  return value!;
};

beforeEach(() => {
  jest.clearAllMocks();
  getItemByKey.mockReturnValue(null as never);
});

test("opens recovery when local data predates an unapplied cleanup", async () => {
  getItemByKey.mockReturnValue("2026-01-01T00:00:00.000Z" as never);
  openRemoteCleanupRecovery.mockResolvedValue(true);

  await expect(
    renderCleanup(cleanedAt).openCleanupRecovery(client, localDB)
  ).resolves.toBe(true);
  expect(localDB.ensureReady).toHaveBeenCalled();
  expect(setItem).not.toHaveBeenCalled();
});

test("records the cleanup when no local user data remains", async () => {
  openRemoteCleanupRecovery.mockResolvedValue(false);

  await expect(
    renderCleanup(` ${cleanedAt} `).openCleanupRecovery(client, localDB)
  ).resolves.toBe(false);
  expect(setItem).toHaveBeenCalledWith(
    LocalStorageKey.localDataCleanedAt,
    cleanedAt
  );
});

test("skips an applied, missing or invalid cleanup marker", async () => {
  getItemByKey.mockReturnValue(cleanedAt as never);
  await renderCleanup(cleanedAt).openCleanupRecovery(client, localDB);
  getItemByKey.mockReturnValue(null as never);
  await renderCleanup(undefined).openCleanupRecovery(client, localDB);
  await renderCleanup("not a date").openCleanupRecovery(client, localDB);

  expect(openRemoteCleanupRecovery).not.toHaveBeenCalled();
  expect(renderCleanup(undefined).recordCleanup()).toBe(true);
  expect(setItem).not.toHaveBeenCalled();
});

test("requires LocalDataCleanupProvider", () => {
  const Probe = () => {
    useLocalDataCleanup();
    return null;
  };
  expect(() => renderToString(<Probe />)).toThrow();
});
