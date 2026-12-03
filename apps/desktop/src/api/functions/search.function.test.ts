import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { setAccessToken } from "@/api/tokens/accessToken";
import { request } from "@/api/functions/helpers/request";
import { SearchRootShelves } from "@/api/functions/search.function";
import { GetMySubShelvesByRootShelfId } from "@/api/functions/subShelf.function";

jest.mock("@/api/functions/helpers/request", () => ({ request: jest.fn() }));
jest.mock("@packages/lib/url/api", () => ({
  APIURLPathDictionary: { origin: () => "https://api.example.invalid" },
  CurrentAPIBaseURL: "v1",
}));

afterEach(() => {
  jest.mocked(request).mockReset();
  setAccessToken("");
});

test("loads every root shelf search page before returning", async () => {
  jest
    .mocked(request)
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            searchRootShelves: {
              searchEdges: [
                {
                  node: {
                    id: "11111111-1111-4111-8111-111111111111",
                    name: "First",
                    permission: AccessControlPermission.Owner,
                    subShelfCount: 1,
                    itemCount: 1,
                    updatedAt: "2026-01-01T00:00:00.000Z",
                    deletedAt: null,
                  },
                },
              ],
              searchPageInfo: {
                hasNextPage: true,
                endEncodedSearchCursor: "next-page",
              },
            },
          },
        })
      )
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            searchRootShelves: {
              searchEdges: [
                {
                  node: {
                    id: "22222222-2222-4222-8222-222222222222",
                    name: "Second",
                    permission: AccessControlPermission.Owner,
                    subShelfCount: 0,
                    itemCount: 0,
                    updatedAt: "2026-01-02T00:00:00.000Z",
                    deletedAt: null,
                  },
                },
              ],
              searchPageInfo: {
                hasNextPage: false,
                endEncodedSearchCursor: null,
              },
            },
          },
        })
      )
    );

  await expect(SearchRootShelves()).resolves.toMatchObject([
    { name: "First" },
    { name: "Second" },
  ]);

  const calls = jest.mocked(request).mock.calls;
  expect(calls).toHaveLength(2);
  expect(
    JSON.parse(calls[0][1]?.body as string).variables.input.after
  ).toBeUndefined();
  expect(JSON.parse(calls[1][1]?.body as string).variables.input.after).toBe(
    "next-page"
  );
});

test("does not return an incomplete root shelf list when a page cursor is missing", async () => {
  jest.mocked(request).mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        data: {
          searchRootShelves: {
            searchEdges: [],
            searchPageInfo: { hasNextPage: true, endEncodedSearchCursor: null },
          },
        },
      })
    )
  );

  await expect(SearchRootShelves()).rejects.toThrow(
    "Search response is missing the root shelf cursor"
  );
});

test("loads every sub shelf page in path order for a root shelf", async () => {
  jest
    .mocked(request)
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            searchSubShelves: {
              searchEdges: [
                {
                  node: {
                    id: "11111111-1111-4111-8111-111111111111",
                    name: "Parent",
                    rootShelfId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                    prevSubShelfId: null,
                    path: ["11111111-1111-4111-8111-111111111111"],
                    deletedAt: null,
                    updatedAt: "2026-01-01T00:00:00.000Z",
                    createdAt: "2026-01-01T00:00:00.000Z",
                  },
                },
              ],
              searchPageInfo: {
                hasNextPage: true,
                endEncodedSearchCursor: "next-page",
              },
            },
          },
        })
      )
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            searchSubShelves: {
              searchEdges: [
                {
                  node: {
                    id: "22222222-2222-4222-8222-222222222222",
                    name: "Child",
                    rootShelfId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                    prevSubShelfId: "11111111-1111-4111-8111-111111111111",
                    path: [
                      "11111111-1111-4111-8111-111111111111",
                      "22222222-2222-4222-8222-222222222222",
                    ],
                    deletedAt: null,
                    updatedAt: "2026-01-02T00:00:00.000Z",
                    createdAt: "2026-01-02T00:00:00.000Z",
                  },
                },
              ],
              searchPageInfo: {
                hasNextPage: false,
                endEncodedSearchCursor: null,
              },
            },
          },
        })
      )
    );

  const response = await GetMySubShelvesByRootShelfId({
    param: { rootShelfId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  });

  expect(response.success).toBe(true);
  const shelves = response.data;
  expect(shelves.map(({ name }) => name)).toEqual(["Parent", "Child"]);
  expect(shelves[0].updatedAt).toEqual(new Date("2026-01-01T00:00:00.000Z"));
  const calls = jest.mocked(request).mock.calls;
  expect(calls).toHaveLength(2);
  expect(JSON.parse(calls[0][1]?.body as string).variables.input).toMatchObject(
    {
      rootShelfId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      isDeletedAt: false,
      sortBy: "PATH_LENGTH",
    }
  );
  expect(JSON.parse(calls[0][1]?.body as string).variables.input.after).toBe(
    undefined
  );
  expect(JSON.parse(calls[1][1]?.body as string).variables.input.after).toBe(
    "next-page"
  );
});

test("does not return an incomplete sub shelf list when a page cursor is missing", async () => {
  jest.mocked(request).mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        data: {
          searchSubShelves: {
            searchEdges: [],
            searchPageInfo: { hasNextPage: true, endEncodedSearchCursor: null },
          },
        },
      })
    )
  );

  await expect(
    GetMySubShelvesByRootShelfId({
      param: { rootShelfId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    })
  ).rejects.toThrow("Search response is missing the sub shelf cursor");
});
