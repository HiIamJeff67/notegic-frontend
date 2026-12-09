import type { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import type {
  CreateItemOutput,
  DeleteItemOutput,
  DeleteManyItemsOutput,
  MoveItemOutput,
  MoveManyItemsOutput,
  UpdateItemOutput,
} from "@api/local/repositories/outputs/item.output";

export type MaterialAndItsParentRecord = {
  id: string;
  name: string;
  size: number;
  contentType: MaterialContentType;
  parseMediaType: string;
  objectKey: string;
  deletedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
  rootShelfId: string;
  parentSubShelfId: string;
  parentSubShelfName: string;
  parentSubShelfPrevSubShelfId: string | null;
  parentSubShelfPath: string[];
  parentSubShelfDeletedAt: Date | null;
  parentSubShelfUpdatedAt: Date;
  parentSubShelfCreatedAt: Date;
};

export type AcknowledgeManyMaterialsOutput = void;

export type UpsertManyOutput = boolean;

export type GetMaterialAndItsParentOutput =
  | MaterialAndItsParentRecord
  | undefined;

export type CreateMaterialOutput = CreateItemOutput;

export type UpdateMaterialOutput = UpdateItemOutput;

export type MoveMaterialOutput = MoveItemOutput;

export type MoveManyMaterialsOutput = MoveManyItemsOutput;

export type RestoreMaterialsOutput = {
  id: string;
  rootShelfId: string;
  parentSubShelfId: string;
  sequence: number;
}[];

export type DeleteMaterialOutput = DeleteItemOutput;

export type DeleteManyMaterialsOutput = DeleteManyItemsOutput;

export type DeleteUnlistedMaterialsOutput = boolean;
