export type AcknowledgeSubShelvesOutput = void;

export type UpsertOutput = boolean;

export type UpsertManyOutput = boolean;

export type GetOneOutput = SubShelfRecord | undefined;

export type GetManyOutput = SubShelfRecord[];

export type GetManyByRootShelfIdsOutput = {
  shelves: SubShelfRecord[];
};

export type CreateSubShelfOutput = {
  id: string;
  sequence: number;
};

export type CreateManySubShelvesOutput = CreateSubShelfOutput[];

export type UpdateSubShelfOutput = CreateSubShelfOutput;

export type UpdateManySubShelvesOutput = UpdateSubShelfOutput[];

export type MoveSubShelvesOutput = { sequence: number };

export type RestoreSubShelvesOutput = RestoredSubShelf[];

export type DeleteSubShelfOutput = CreateSubShelfOutput;

export type DeleteManySubShelvesOutput = DeleteSubShelfOutput[];

export type SubShelfRecord = {
  id: string;
  name: string;
  rootShelfId: string;
  prevSubShelfId: string | null;
  path: string[];
  updatedAt: Date;
  createdAt: Date;
};

export type RestoredSubShelf = {
  id: string;
  rootShelfId: string;
  prevSubShelfId: string | null;
  sequence: number;
};

export type DeleteUnlistedSubShelvesOutput = boolean;
