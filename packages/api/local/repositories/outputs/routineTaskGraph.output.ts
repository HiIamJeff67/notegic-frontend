import type { UpdateRoutineTaskGraphByRoutineIdResponse } from "@api/interfaces/routineTaskDependency.interface";
import type { RoutineTask, RoutineTaskDependency } from "@api/local/schemas";

export type UpsertDependenciesOutput = boolean;

export type ApplyConfirmedRoutineTaskGraphOutput = void;

export type AcknowledgeRoutineTaskGraphOutput = void;

export type GetRoutineTaskDependenciesOutput =
  UpdateRoutineTaskGraphByRoutineIdResponse["data"]["dependencies"];

export type SaveRoutineTaskGraphOutput = {
  sequence: number;
  graph: RoutineTaskGraphRecord;
};

export type RoutineTaskGraphRecord = {
  definitionVersion: number;
  tasks: (typeof RoutineTask.$inferSelect)[];
  dependencies: (typeof RoutineTaskDependency.$inferSelect)[];
  updatedAt: Date;
};
