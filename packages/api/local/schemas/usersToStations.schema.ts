import { AccessControlPermission } from "@api/interfaces/enums";
import { relations, sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { Station } from "@api/local/schemas/station.schema";
import { User } from "@api/local/schemas/user.schema";

export const UsersToStations = sqliteTable(
  "UsersToStationsTable",
  {
    userPublicId: text("user_public_id")
      .notNull()
      .references(() => User.publicId),
    stationId: text("station_id")
      .notNull()
      .references(() => Station.id),
    permission: text("permission").$type<AccessControlPermission>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(new Date()),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(new Date()),
  },
  table => [
    index("users_to_stations_station_idx").on(table.stationId),
    primaryKey({ columns: [table.userPublicId, table.stationId] }),
    uniqueIndex("users_to_stations_unique_idx_station_owner")
      .on(table.stationId)
      .where(sql`${table.permission} = 'Owner'`),
  ]
);

export const UsersToStationsRelations = relations(
  UsersToStations,
  ({ one }) => ({
    user: one(User, {
      fields: [UsersToStations.userPublicId],
      references: [User.publicId],
    }),
    station: one(Station, {
      fields: [UsersToStations.stationId],
      references: [Station.id],
    }),
  })
);
