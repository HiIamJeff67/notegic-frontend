import type { ItemType } from "@api/interfaces/enums";
import type { Routine } from "@api/local/schemas";

export type RoutineValues = {
  id: string;
  stationId: string;
  title: string;
  timeoutSeconds: number;
  phase: typeof Routine.$inferSelect.phase;
  isActive: boolean;
  hasCustomSchedule: boolean;
  definitionVersion: number;
  isPinned: boolean;
  scheduledStartAt: Date;
  scheduledEndAt: Date;
  period: typeof Routine.$inferSelect.period;
  timezone: string;
  deletedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
  tagIds: string[];
  taskIds: string[];
  itemIds: string[];
  description?: string;
};

export type UpsertManyInput = {
  ownerPublicId: string;
  routines: RoutineValues[];
};

export type AcknowledgeManyRoutinesInput = {
  routines: {
    id: string;
    sequence: number;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
    definitionVersion?: number;
  }[];
};

export type GetRoutineInput = {
  id: string;
  ownerPublicId: string;
  areDeleted?: boolean;
};

export type GetManyRoutinesInput = {
  ownerPublicId: string;
  stationIds?: string[];
  from?: Date;
  to?: Date;
  areDeleted?: boolean;
};

export type CreateRoutineInput = {
  ownerPublicId: string;
  routine: RoutineValues;
};

export type UpdateRoutineInput = {
  id: string;
  ownerPublicId: string;
  values: Partial<
    Omit<
      RoutineValues,
      | "id"
      | "tagIds"
      | "taskIds"
      | "itemIds"
      | "createdAt"
      | "updatedAt"
      | "deletedAt"
      | "phase"
      | "definitionVersion"
    >
  >;
  setNull?: Record<string, boolean>;
};

export type LinkRoutineTagInput = {
  ownerPublicId: string;
  routineId: string;
  routineTagId: string;
  isUnlink: boolean;
};

export type LinkRoutineItemInput = {
  ownerPublicId: string;
  routineId: string;
  itemId: string;
  itemType: ItemType;
  isUnlink: boolean;
};

export type RestoreRoutineInput = DeleteRoutineInput;

export type RestoreManyRoutinesInput = {
  ids: string[];
  ownerPublicId: string;
};

export type DeleteUnlistedRoutinesInput = {
  stationIds: string[];
  exceptIds: string[];
  at?: Date;
};

export type DeleteRoutineInput = {
  id: string;
  ownerPublicId: string;
};
