import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import { useContext } from "react";
import { ShelfItemContext } from "./ShelfItemProvider";

export const useShelfItem = () => {
  const shelfItem = useContext(ShelfItemContext);

  if (shelfItem === undefined) {
    throw new NotegicLocalDatabaseError(
      LocalDatabaseClientExceptions.LocalDatabaseUnavailable()
    );
  }

  return shelfItem;
};
