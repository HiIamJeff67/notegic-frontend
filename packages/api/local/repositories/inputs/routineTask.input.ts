import type {
  CreateRoutineTaskByRoutineIdRequest,
  UpdateMyRoutineTaskByIdRequest,
} from "@api/interfaces/routineTask.interface";
import type { RoutineTask } from "@api/local/schemas";

export type UpsertManyInput = {
  ownerPublicId: string;
  tasks: (typeof RoutineTask.$inferSelect)[];
  routineIds?: string[];
};

export type AcknowledgeRoutineTaskInput = {
  ownerPublicId: string;
  sequence: number;
  routineId: string;
  createdAt?: Date;
  updatedAt?: Date;
  definitionVersion?: number;
};

export type GetRoutineTaskInput = {
  id: string;
  ownerPublicId: string;
  isDeleted?: boolean;
};

export type GetManyRoutineTasksInput = {
  ownerPublicId: string;
  routineIds?: string[];
  areDeleted?: boolean;
};

export type CreateRoutineTaskInput = {
  ownerPublicId: string;
  task: CreateRoutineTaskByRoutineIdRequest["body"] & { id: string };
};

export type UpdateRoutineTaskInput = {
  ownerPublicId: string;
  id: string;
  values: UpdateMyRoutineTaskByIdRequest["body"]["values"];
  setNull?: UpdateMyRoutineTaskByIdRequest["body"]["setNull"];
};

export type HardDeleteUnlistedRoutineTasksInput = {
  routineIds: string[];
  exceptIds: string[];
};

export type HardDeleteRoutineTaskInput = {
  ownerPublicId: string;
  id: string;
};
