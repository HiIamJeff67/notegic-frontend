import type { UpdateMyBlockPackByIdRequest } from "@api/interfaces/blockPack.interface";
import type {
  AcknowledgeItemsInput,
  CreateItemInput,
  DeleteItemInput,
  DeleteManyItemsInput,
  DeleteUnlistedItemsInput,
  MoveItemInput,
  MoveManyItemsInput,
  RestoreItemsInput,
  UpdateItemInput,
} from "@api/local/repositories/inputs/item.input";
import type { SupportedIcon } from "@lib/types/supportedIcon.type";

export type UpsertInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  icon: SupportedIcon | null;
  headerBackgroundURL: string | null;
  blockCount: number;
  deletedAt?: Date | null;
  at: Date;
  createdAt: Date;
};

export type AcknowledgeManyBlockPacksInput = AcknowledgeItemsInput;

export type UpsertManyInput = {
  blockPacks: UpsertInput[];
};

export type CreateBlockPackInput = Omit<CreateItemInput, "type"> & {
  blockPack?: {
    icon: SupportedIcon | null;
    headerBackgroundURL: string | null;
  };
};

export type CreateManyBlockPacksInput = {
  items: (Omit<CreateItemInput, "rootShelfId" | "type"> & {
    blockPack?: CreateBlockPackInput["blockPack"];
  })[];
};

export type UpdateBlockPackInput = Omit<UpdateItemInput, "type" | "values"> & {
  values: UpdateMyBlockPackByIdRequest["body"]["values"];
  setNull?: UpdateMyBlockPackByIdRequest["body"]["setNull"];
};

export type UpdateManyBlockPacksInput = {
  items: Pick<UpdateBlockPackInput, "id" | "values" | "setNull">[];
  ownerPublicId: string;
};

export type MoveBlockPackInput = Omit<MoveItemInput, "type">;

export type MoveManyBlockPacksInput = Omit<MoveManyItemsInput, "type">;

export type RestoreBlockPacksInput = Omit<RestoreItemsInput, "type">;

export type DeleteBlockPackInput = Omit<DeleteItemInput, "type">;

export type DeleteManyBlockPacksInput = Omit<DeleteManyItemsInput, "type">;

export type DeleteUnlistedBlockPacksInput = Omit<
  DeleteUnlistedItemsInput,
  "type"
>;
