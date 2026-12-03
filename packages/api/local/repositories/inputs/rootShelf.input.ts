import type { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";

export type CreateRootShelfInput = {
  id: string;
  name: string;
  ownerPublicId: string;
  at?: Date;
};

export type CreateManyRootShelvesInput = {
  shelves: CreateRootShelfInput[];
};

export type GetRootShelfInput = {
  id: string;
};

export type GetObservedRootShelfInput = {
  id: string;
  ownerPublicId: string;
  isDeleted?: boolean;
};

export type UpsertObservedRootShelfInput = {
  id: string;
  name: string;
  ownerPublicId: string;
  permission: AccessControlPermission;
  subShelfCount: number;
  itemCount: number;
  at: Date;
};

export type GetManyRootShelvesInput = {
  ids?: string[];
  ownerPublicId?: string;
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

export type RestoreRootShelfInput = {
  id: string;
  ownerPublicId: string;
  at?: Date;
};

export type RestoreManyRootShelvesInput = {
  shelves: RestoreRootShelfInput[];
};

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
