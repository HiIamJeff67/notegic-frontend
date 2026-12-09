import type {
  MoveMySubShelfRequest,
  MoveMySubShelvesByRootShelfIdRequest,
  MoveMySubShelvesByRootShelfIdsRequest,
} from "@api/interfaces/subShelf.interface";

export type AcknowledgeSubShelvesInput = {
  shelves: {
    id: string;
    sequence: number;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
  }[];
};

export type UpsertInput = {
  id: string;
  name: string;
  rootShelfId: string;
  prevSubShelfId: string | null;
  path: string[];
  at: Date;
};

export type UpsertManyInput = {
  shelves: UpsertInput[];
};

export type GetOneInput = {
  id: string;
  isDeleted?: boolean;
};

export type GetManyInput = {
  rootShelfId?: string;
  prevSubShelfId?: string;
  areDeleted?: boolean;
};

export type GetManyByRootShelfIdsInput = {
  rootShelfIds: string[];
};

export type CreateSubShelfInput = {
  id: string;
  name: string;
  rootShelfId: string;
  ownerPublicId: string;
  prevSubShelfId?: string | null;
  path?: string[];
  at?: Date;
};

export type CreateManySubShelvesInput = {
  shelves: CreateSubShelfInput[];
};

export type UpdateSubShelfInput = {
  id: string;
  name: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type UpdateManySubShelvesInput = {
  shelves: UpdateSubShelfInput[];
};

export type MoveSubShelvesInput = {
  ownerPublicId: string;
  request:
    | MoveMySubShelfRequest
    | MoveMySubShelvesByRootShelfIdRequest
    | MoveMySubShelvesByRootShelfIdsRequest;
};

export type RestoreSubShelvesInput = {
  ids: string[];
  ownerPublicId: string;
  at?: Date;
};

export type DeleteSubShelfInput = {
  id: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type DeleteManySubShelvesInput = {
  ids: string[];
  ownerPublicId: string;
  at?: Date;
};

export type DeleteUnlistedSubShelvesInput = {
  rootShelfId: string;
  exceptIds: string[];
  at?: Date;
};
