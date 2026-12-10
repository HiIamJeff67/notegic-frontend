import type { RoutineTask } from "@api/local/schemas";

export type UpsertManyOutput = boolean;

export type AcknowledgeRoutineTaskOutput = void;

export type RoutineTaskRecord = typeof RoutineTask.$inferSelect;

export type GetRoutineTaskOutput = RoutineTaskRecord | null;

export type GetManyRoutineTasksOutput = RoutineTaskRecord[];

export type CreateRoutineTaskOutput = {
  task: Omit<RoutineTaskRecord, "priority" | "maxAttempts"> &
    Partial<Pick<RoutineTaskRecord, "priority" | "maxAttempts">>;
  sequence: number;
};

export type UpdateRoutineTaskOutput = {
  sequence: number;
  updatedAt: Date;
  routineId: string;
};

export type HardDeleteUnlistedRoutineTasksOutput = boolean;

export type HardDeleteRoutineTaskOutput = {
  sequence: number;
  routineId: string;
};
