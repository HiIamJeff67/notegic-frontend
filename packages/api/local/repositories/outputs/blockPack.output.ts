import type {
  CreateItemOutput,
  DeleteItemOutput,
  DeleteManyItemsOutput,
  MoveItemOutput,
  MoveManyItemsOutput,
  UpdateItemOutput,
  UpdateManyItemsOutput,
} from "@api/local/repositories/outputs/item.output";

export type AcknowledgeManyBlockPacksOutput = void;

export type UpsertManyOutput = boolean;

export type CreateBlockPackOutput = CreateItemOutput;

export type CreateManyBlockPacksOutput = CreateItemOutput[];

export type UpdateBlockPackOutput = UpdateItemOutput;

export type UpdateManyBlockPacksOutput = UpdateManyItemsOutput;

export type MoveBlockPackOutput = MoveItemOutput;

export type MoveManyBlockPacksOutput = MoveManyItemsOutput;

export type RestoreBlockPacksOutput = {
  id: string;
  rootShelfId: string;
  parentSubShelfId: string;
  sequence: number;
}[];

export type DeleteBlockPackOutput = DeleteItemOutput;

export type DeleteManyBlockPacksOutput = DeleteManyItemsOutput;

export type DeleteUnlistedBlockPacksOutput = boolean;
