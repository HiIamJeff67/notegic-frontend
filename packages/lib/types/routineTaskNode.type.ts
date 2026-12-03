import { RoutineTaskPurpose } from "@lib/types/routineTaskPurpose.type";
import type { RoutineTaskRecordStatus } from "@lib/types/routineTaskRecordStatus.type";
import type { UUID } from "crypto";

export interface RoutineTaskNode {
  id: UUID;
  routineId: UUID;
  // Backend no longer returns stationId for routine tasks. Keep this as a
  // UI-only denormalized field derived from the parent routine.
  stationId: UUID;
  title: string;
  payload: { purpose: RoutineTaskPurpose; [key: string]: any };
  priority: number;
  previousRoutineTaskIds: UUID[];
  executionStatus?: RoutineTaskRecordStatus | null;
  maxAttempts: number;
  updatedAt: Date;
  createdAt: Date;
}

export const getDefaultRoutineTaskNode = (
  routineTaskId: UUID,
  routineId: UUID,
  stationId: UUID
): RoutineTaskNode => ({
  id: routineTaskId,
  routineId,
  stationId,
  title: "Untitled",
  payload: { schemaVersion: 1, purpose: RoutineTaskPurpose.GetBlockPack },
  priority: 0,
  previousRoutineTaskIds: [],
  maxAttempts: 1,
  updatedAt: new Date(),
  createdAt: new Date(),
});
