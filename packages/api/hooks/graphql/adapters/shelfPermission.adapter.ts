import type { SearchLocalDatabase } from "@api/hooks/graphql/adapters/adapter.type";
import type { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { UsersToShelves } from "@api/local/schemas";
import { and, eq, exists, inArray, type SQLWrapper } from "drizzle-orm";

export class ShelfPermissionAdapter {
  static has(
    database: SearchLocalDatabase,
    userPublicId: string,
    rootShelfId: SQLWrapper,
    permissions: AccessControlPermission[]
  ) {
    return exists(
      database
        .select({ rootShelfId: UsersToShelves.rootShelfId })
        .from(UsersToShelves)
        .where(
          and(
            eq(UsersToShelves.userPublicId, userPublicId),
            eq(UsersToShelves.rootShelfId, rootShelfId),
            inArray(UsersToShelves.permission, permissions)
          )
        )
    );
  }
}
