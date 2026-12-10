import type { Routine } from "@api/local/schemas";

export type UpsertManyOutput = boolean;

export type AcknowledgeManyRoutinesOutput = void;

export type RoutineRecord = {
  id: string;
  stationId: string;
  title: string;
  description: string;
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
  admissionState: "Unknown" | "Paused";
};

export type GetRoutineOutput = RoutineRecord | null;

export type GetManyRoutinesOutput = Omit<RoutineRecord, "description">[];

export type CreateRoutineOutput = {
  sequence: number;
  createdAt: Date;
};

export type UpdateRoutineOutput = {
  sequence: number;
  updatedAt: Date;
  definitionVersion: number;
};

export type LinkRoutineOutput = {
  sequence: number;
  updatedAt: Date;
};

export type LinkRoutineTagOutput = LinkRoutineOutput;

export type LinkRoutineItemOutput = LinkRoutineOutput;

export type RestoreRoutineOutput = LinkRoutineOutput;

export type RestoreManyRoutinesOutput = {
  sequence: number | null;
  routines: (typeof Routine.$inferSelect)[];
};

export type DeleteUnlistedRoutinesOutput = boolean;

export type DeleteRoutineOutput = {
  sequence: number;
  deletedAt: Date;
};
