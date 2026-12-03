import type { CreateBlockPackRequest } from "@api/interfaces/blockPack.interface";
import { ItemType } from "@api/interfaces/enums/itemType.enum";

export type CreateItemInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  ownerPublicId: string;
  type: ItemType;
  blockPack?: Pick<
    CreateBlockPackRequest["body"],
    "icon" | "headerBackgroundURL"
  >;
  at?: Date;
};

export type UpdateItemInput = {
  id: string;
  name: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type DeleteItemInput = {
  id: string;
  rootShelfId: string;
  ownerPublicId: string;
  at?: Date;
};

export type GetManyItemsInput = {
  parentSubShelfIds: string[];
};

export type GetObservedItemInput = {
  id: string;
  isDeleted?: boolean;
};

export type GetObservedManyItemsInput = {
  parentSubShelfId?: string;
  rootShelfId?: string;
  type?: ItemType;
  areDeleted?: boolean;
};

export type UpsertObservedManyItemsInput = {
  items: UpsertObservedItemInput[];
};

export type UpsertObservedItemInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  type: ItemType;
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
