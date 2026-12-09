import { ItemType } from "@api/interfaces/enums/itemType.enum";

export type UpsertManyInput = {
  items: UpsertInput[];
};

export type UpsertInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  type: ItemType;
  deletedAt?: Date | null;
  at: Date;
};

export type AcknowledgeItemsInput = {
  items: {
    id: string;
    sequence: number;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
  }[];
};

export type GetManyByParentSubShelfIdsInput = {
  parentSubShelfIds: string[];
};

export type GetOneInput = {
  id: string;
  ownerPublicId?: string;
  type?: ItemType;
  isDeleted?: boolean;
};

export type GetManyInput = {
  parentSubShelfId?: string;
  rootShelfId?: string;
  type?: ItemType;
  areDeleted?: boolean;
};

export type CreateItemInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  ownerPublicId: string;
  type: ItemType;
  at?: Date;
};

export type CreateManyItemsInput = {
  items: Omit<CreateItemInput, "rootShelfId">[];
};

export type UpdateItemInput = {
  id: string;
  type?: ItemType.Material | ItemType.BlockPack;
  values: { name?: string };
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type UpdateManyItemsInput = {
  items: Pick<UpdateItemInput, "id" | "values">[];
  ownerPublicId: string;
  type: ItemType.Material | ItemType.BlockPack;
  at?: Date;
};

export type MoveItemInput = {
  id: string;
  ownerPublicId: string;
  type: ItemType.Material | ItemType.BlockPack;
  destinationParentSubShelfId: string;
  at?: Date;
};

export type MoveManyItemsInput = {
  items: Pick<MoveItemInput, "id" | "destinationParentSubShelfId">[];
  ownerPublicId: string;
  type: ItemType.Material | ItemType.BlockPack;
  at?: Date;
};

export type RestoreItemsInput = {
  ids: string[];
  ownerPublicId: string;
  type: ItemType;
  at?: Date;
};

export type RestoredItem = {
  id: string;
  rootShelfId: string;
  parentSubShelfId: string;
  sequence: number;
};

export type DeleteItemInput = {
  id: string;
  type?: ItemType.Material | ItemType.BlockPack;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type DeleteManyItemsInput = {
  ids: string[];
  ownerPublicId: string;
  type: ItemType.Material | ItemType.BlockPack;
  at?: Date;
};

export type DeleteUnlistedItemsInput = {
  rootShelfId: string;
  type: ItemType.Material | ItemType.BlockPack;
  exceptIds: string[];
  at?: Date;
};
