import type { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";

export type AcknowledgeRootShelvesOutput = void;

export type UpsertOutput = boolean;

export type RequireRootShelfWritePermissionsOutput = void;

export type GetOneOutput =
  | {
      id: string;
      name: string;
      subShelfCount: number;
      itemCount: number;
      lastAnalyzedAt: Date;
      deletedAt: Date | null;
      updatedAt: Date;
      createdAt: Date;
    }
  | undefined;

export type GetOneByOwnerOutput =
  | (Exclude<GetOneOutput, undefined> & {
      permission: AccessControlPermission;
    })
  | undefined;

export type GetManyOutput = {
  shelves: Exclude<GetOneOutput, undefined>[];
};

export type CreateRootShelfOutput = {
  id: string;
  sequence: number;
};

export type CreateManyRootShelvesOutput = {
  shelves: CreateRootShelfOutput[];
};

export type UpdateRootShelfOutput = {
  id: string;
  sequence: number;
};

export type UpdateManyRootShelvesOutput = {
  shelves: UpdateRootShelfOutput[];
};

export type RestoreRootShelfOutput = {
  id: string;
  sequence: number;
};

export type RestoreManyRootShelvesOutput = {
  shelves: RestoreRootShelfOutput[];
};

export type DeleteRootShelfOutput = {
  id: string;
  sequence: number;
};

export type DeleteManyRootShelvesOutput = {
  shelves: DeleteRootShelfOutput[];
};

export type DeleteUnlistedRootShelvesOutput = boolean;
