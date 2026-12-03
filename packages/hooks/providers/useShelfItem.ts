import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import { useContext } from "react";
import { ShelfItemContext } from "@hooks/providers/ShelfItemProvider";

export const useShelfItem = () => {
  const shelfItem = useContext(ShelfItemContext);

  if (shelfItem === undefined) {
    throw new NotegicLocalDatabaseError(
      LocalDatabaseClientExceptions.LocalDatabaseUnavailable()
    );
  }

  return shelfItem;
};
