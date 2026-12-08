import type {
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@api/interfaces/routineTaskDependency.interface";

export type UpsertDependenciesInput = {
  ownerPublicId: string;
  routineId: string;
  dependencies: UpdateRoutineTaskGraphByRoutineIdResponse["data"]["dependencies"];
};

export type ApplyConfirmedRoutineTaskGraphInput = {
  request: UpdateRoutineTaskGraphByRoutineIdRequest;
  graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"];
};

export type AcknowledgeRoutineTaskGraphInput = {
  ownerPublicId: string;
  sequence: number;
  routineId: string;
  graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"];
};

export type GetRoutineTaskDependenciesInput = {
  ownerPublicId: string;
  routineId: string;
};

export type SaveRoutineTaskGraphInput = {
  ownerPublicId: string;
  request: UpdateRoutineTaskGraphByRoutineIdRequest;
};
