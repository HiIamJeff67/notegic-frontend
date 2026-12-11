import { IndexedDB } from "@lib/storage/indexedDB";
import { entries, getMany, keys } from "idb-keyval";

jest.mock("idb-keyval", () => ({
  entries: jest.fn(),
  getMany: jest.fn(),
  keys: jest.fn(),
}));

it("exports every Notegic namespace without including unrelated keys", async () => {
  jest.mocked(entries).mockResolvedValue([
    ["notegic_user_blockPackYjsDocuments", { contents: [1] }],
    ["unrelated", "ignored"],
  ]);
  await expect(IndexedDB.getAllItems()).resolves.toEqual({
    user_blockPackYjsDocuments: { contents: [1] },
  });
});

it("fails a recovery backup when IndexedDB cannot be read", async () => {
  jest.mocked(entries).mockRejectedValue(new Error("unavailable storage"));
  await expect(IndexedDB.getAllItems()).rejects.toThrow("unavailable storage");
});

it("counts unresolved Yjs updates across current, old, and legacy accounts", async () => {
  jest
    .mocked(keys)
    .mockResolvedValue([
      "notegic_user-a_blockPackYjsDocuments",
      "notegic_user-b_blockPackYjsRejectedDrafts",
      "notegic_blockPackYjsDocuments",
      "notegic_materialAttachments",
    ]);
  jest.mocked(getMany).mockResolvedValue([
    {
      contents: [
        { needsFlush: true },
        { needsFlush: false },
        { needsFlush: true },
      ],
    },
    { contents: [{}, {}] },
    { contents: [{ needsFlush: true }] },
  ]);

  await expect(IndexedDB.getUnresolvedYjsUpdateCount()).resolves.toBe(5);
});

it("fails closed when a Yjs cache cannot be read", async () => {
  jest.mocked(keys).mockResolvedValue(["notegic_user-a_blockPackYjsDocuments"]);
  jest.mocked(getMany).mockRejectedValue(new Error("unavailable storage"));

  await expect(IndexedDB.getUnresolvedYjsUpdateCount()).rejects.toThrow(
    "unavailable storage"
  );
});
