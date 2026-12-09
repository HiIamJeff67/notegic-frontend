import { ItemType } from "@api/interfaces/enums/itemType.enum";

export type ItemRecord = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  type: ItemType;
  updatedAt: Date;
  createdAt: Date;
};

export type UpsertManyOutput = boolean;

export type UpsertOutput = boolean;

export type AcknowledgeManyItemsOutput = void;

export type GetManyByParentSubShelfIdsOutput = {
  items: ItemRecord[];
};

export type GetOneOutput = ItemRecord | undefined;

export type GetManyOutput = ItemRecord[];

export type CreateItemOutput = {
  id: string;
  sequence: number;
};

export type CreateManyItemsOutput = CreateItemOutput[];

export type UpdateItemOutput = CreateItemOutput;

export type UpdateManyItemsOutput = UpdateItemOutput[];

export type MoveItemOutput = {
  id: string;
  sequence?: number;
};

export type MoveManyItemsOutput = MoveItemOutput[];

export type DeleteItemOutput = CreateItemOutput;

export type DeleteManyItemsOutput = DeleteItemOutput[];

export type DeleteUnlistedItemsOutput = string[];
