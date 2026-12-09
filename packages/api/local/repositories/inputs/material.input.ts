import type { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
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

export type UpsertInput = {
  id: string;
  name: string;
  rootShelfId: string;
  parentSubShelfId: string;
  size: number;
  contentType: MaterialContentType;
  parseMediaType: string;
  objectKey: string;
  deletedAt?: Date | null;
  at: Date;
  createdAt: Date;
};

export type AcknowledgeManyMaterialsInput = AcknowledgeItemsInput;

export type UpsertManyInput = {
  materials: UpsertInput[];
};

export type GetMaterialAndItsParentInput = {
  id: string;
  ownerPublicId: string;
  isDeleted?: boolean;
};

export type CreateMaterialInput = Omit<CreateItemInput, "blockPack" | "type">;

export type UpdateMaterialInput = Omit<
  UpdateItemInput,
  "setNull" | "type" | "values"
> & { values: { name?: string } };

export type MoveMaterialInput = Omit<MoveItemInput, "type">;

export type MoveManyMaterialsInput = Omit<MoveManyItemsInput, "type">;

export type RestoreMaterialsInput = Omit<RestoreItemsInput, "type">;

export type DeleteMaterialInput = Omit<DeleteItemInput, "type">;

export type DeleteManyMaterialsInput = Omit<DeleteManyItemsInput, "type">;

export type DeleteUnlistedMaterialsInput = Omit<
  DeleteUnlistedItemsInput,
  "type"
>;
