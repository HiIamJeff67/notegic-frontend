import { queryKeys } from "@api/queryKeys";

test("sub shelf queries with different result shapes use different keys", () => {
  expect(queryKeys.subShelf.manyByPrevSubShelfId(undefined, false)).not.toEqual(
    queryKeys.subShelf.manyAndItemsByPrevSubShelfId(undefined, false)
  );
});
