import { UserPlan, UserRole, UserStatus } from "@packages/api/interfaces/enums";
import type { UserData } from "@packages/api/interfaces/types/user.type";
import type {
  GetMeResponse,
  GetUserDataResponse,
} from "@packages/api/interfaces/user.interface";
import { defaultClient as localDB } from "@packages/api/local/client";
import { User } from "@packages/api/local/schemas/user.schema";
import { eq } from "drizzle-orm";

const toUserData = (row: typeof User.$inferSelect): UserData => ({
  publicId: row.publicId,
  name: row.name,
  displayName: row.displayName,
  email: row.email,
  role: UserRole.Normal,
  plan: UserPlan.Free,
  status: Object.values(UserStatus).includes(row.status as UserStatus)
    ? (row.status as UserStatus)
    : UserStatus.Online,
  avatarURL: "",
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export class UserLocalSynchronizer {
  static getLoggedInUser = async (): Promise<UserData | null> => {
    const [loggedInUser] = await localDB
      .select()
      .from(User)
      .where(eq(User.isLoggedIn, true))
      .limit(1);

    return loggedInUser?.publicId ? toUserData(loggedInUser) : null;
  };

  static clearLoggedIn = async (): Promise<void> => {
    await localDB
      .update(User)
      .set({ isLoggedIn: false, status: UserStatus.Offline });
  };

  static syncGetUserData = async (
    response: GetUserDataResponse
  ): Promise<void> => {
    await localDB.transaction(async tx => {
      const [current] = await tx
        .select({ publicId: User.publicId })
        .from(User)
        .where(eq(User.isLoggedIn, true))
        .limit(1);

      if (!current || current.publicId !== response.data.publicId) return;

      await tx
        .insert(User)
        .values({
          publicId: response.data.publicId,
          name: response.data.name,
          displayName: response.data.displayName,
          email: response.data.email,
          status: response.data.status,
          isLoggedIn: true,
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
        })
        .onConflictDoUpdate({
          target: User.publicId,
          set: {
            name: response.data.name,
            displayName: response.data.displayName,
            email: response.data.email,
            status: response.data.status,
            isLoggedIn: true,
            updatedAt: response.data.updatedAt,
            createdAt: response.data.createdAt,
          },
        });
    });
  };

  static syncGetMe = async (response: GetMeResponse): Promise<void> => {
    await localDB.transaction(async tx => {
      const [current] = await tx
        .select({ publicId: User.publicId })
        .from(User)
        .where(eq(User.isLoggedIn, true))
        .limit(1);

      if (!current || current.publicId !== response.data.publicId) return;

      await tx
        .insert(User)
        .values({
          publicId: response.data.publicId,
          name: response.data.name,
          displayName: response.data.displayName,
          email: response.data.email,
          status: response.data.status,
          isLoggedIn: true,
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
        })
        .onConflictDoUpdate({
          target: User.publicId,
          set: {
            name: response.data.name,
            displayName: response.data.displayName,
            email: response.data.email,
            status: response.data.status,
            isLoggedIn: true,
            updatedAt: response.data.updatedAt,
            createdAt: response.data.createdAt,
          },
        });
    });
  };
}
