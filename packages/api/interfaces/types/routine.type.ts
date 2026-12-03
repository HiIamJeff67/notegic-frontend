import { z } from "zod";

export { RoutineAdmissionStates } from "@lib/types/routineAdmission.type";
export type { RoutineAdmissionState } from "@lib/types/routineAdmission.type";

export const RoutineTimeoutSchema = z
  .number({ error: "validation.timeout" })
  .int({ error: "validation.timeout" })
  .min(60, { error: "validation.timeout" })
  .max(3600, { error: "validation.timeout" });
