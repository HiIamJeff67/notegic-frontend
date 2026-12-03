import { z } from "zod";

export const RoutineTaskDependencyIdentitySchema = z.object({
  expectedDefinitionVersion: z.number().int().positive().optional(),
  routineTaskId: z.uuidv4(),
  previousRoutineTaskId: z.uuidv4(),
});

export const RoutineTaskDependencySchema =
  RoutineTaskDependencyIdentitySchema.extend({
    description: z.string().max(128),
    progress: z.int32().min(0).max(100),
    updatedAt: z.coerce.date(),
    createdAt: z.coerce.date(),
  });

export type RoutineTaskDependency = z.infer<typeof RoutineTaskDependencySchema>;
