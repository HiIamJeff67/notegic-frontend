import type { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";

export type AcknowledgeRootShelvesInput = {
  shelves: {
    id: string;
    sequence: number;
    createdAt?: Date;
    lastAnalyzedAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
  }[];
};

export type UpsertInput = {
  id: string;
  name: string;
  ownerPublicId: string;
  permission: AccessControlPermission;
  subShelfCount: number;
  itemCount: number;
  at: Date;
};

export type RequireRootShelfWritePermissionsInput = {
  shelves: { id: string; ownerPublicId: string }[];
};

export type GetOneInput = {
  id: string;
};

export type GetOneByOwnerInput = {
  id: string;
  ownerPublicId: string;
  isDeleted?: boolean;
};

export type GetManyInput = {
  ids?: string[];
  ownerPublicId?: string;
};

export type CreateRootShelfInput = {
  id: string;
  name: string;
  ownerPublicId: string;
  at?: Date;
};

export type CreateManyRootShelvesInput = {
  shelves: CreateRootShelfInput[];
};

export type UpdateRootShelfInput = {
  id: string;
  name: string;
  ownerPublicId: string;
  at?: Date;
};

export type UpdateManyRootShelvesInput = {
  shelves: UpdateRootShelfInput[];
};

export type RestoreRootShelfInput = {
  id: string;
  ownerPublicId: string;
  at?: Date;
};

export type RestoreManyRootShelvesInput = {
  shelves: RestoreRootShelfInput[];
};

export type DeleteRootShelfInput = {
  id: string;
  ownerPublicId: string;
  affected?: {
    subShelfIds: string[];
    materialIds: string[];
  };
  at?: Date;
};

export type DeleteManyRootShelvesInput = {
  shelves: DeleteRootShelfInput[];
};

export type DeleteUnlistedRootShelvesInput = {
  ownerPublicId: string;
  exceptIds: string[];
  at?: Date;
};
