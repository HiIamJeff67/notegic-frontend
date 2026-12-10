import type { SupportedIcon } from "@api/interfaces/enums";

export type UpsertManyOutput = boolean;

export type AcknowledgeManyRoutineTagsOutput = void;

export type RoutineTagRecord = {
  id: string;
  name: string;
  color: string;
  icon: SupportedIcon | null;
  updatedAt: Date;
  createdAt: Date;
};

export type GetOneOutput = RoutineTagRecord | undefined;

export type GetManyOutput = RoutineTagRecord[];

export type CreateManyRoutineTagsOutput = {
  routineTags: {
    id: string;
    sequence: number;
    createdAt: Date;
  }[];
};

export type UpdateManyRoutineTagsOutput = {
  updatedAt: Date;
};

export type HardDeleteUnlistedRoutineTagsOutput = boolean;

export type HardDeleteManyRoutineTagsOutput = {
  deletedAt: Date;
  ids: string[];
};
