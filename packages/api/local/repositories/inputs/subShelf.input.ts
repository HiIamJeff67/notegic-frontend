export type CreateSubShelfInput = {
  id: string;
  name: string;
  rootShelfId: string;
  ownerPublicId: string;
  prevSubShelfId?: string | null;
  path?: string[];
  at?: Date;
};

export type UpdateSubShelfInput = {
  id: string;
  name: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type DeleteSubShelfInput = {
  id: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type GetManySubShelvesInput = {
  rootShelfIds: string[];
};

export type GetObservedSubShelfInput = {
  id: string;
  isDeleted?: boolean;
};

export type GetObservedManySubShelvesInput = {
  rootShelfId?: string;
  prevSubShelfId?: string;
  areDeleted?: boolean;
};

export type UpsertObservedManySubShelvesInput = {
  shelves: UpsertObservedSubShelfInput[];
};

export type UpsertObservedSubShelfInput = {
  id: string;
  name: string;
  rootShelfId: string;
  prevSubShelfId: string | null;
  path: string[];
  at: Date;
};

export type AcknowledgeSubShelvesInput = {
  shelves: {
    id: string;
    sequence: number;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
  }[];
};
