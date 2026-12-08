import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import { AllRoutineTaskPurposes } from "@api/interfaces/enums";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import {
  CreateRoutineTaskBodySchema,
  RoutineTaskDefinitionSchema,
  RoutineTaskEditablePayloadSchema,
  RoutineTaskMaxAttemptsSchema,
  RoutineTaskPrioritySchema,
} from "@api/interfaces/types/routineTask.type";
import {
  RoutineTaskPayloadSchema,
  RoutineTaskPayloadSizeSchema,
} from "@api/interfaces/types/routineTaskPayload.type";
import { ItemNameSchema } from "@api/interfaces/types/workspace.type";
import {
  VisualizePermissionRequestSchema,
  VisualizeResponseSchema,
} from "@api/interfaces/visualize.interface";
import { z } from "zod";

/* ============================== GetMyRoutineTaskById ============================== */

export const GetMyRoutineTaskByIdRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: z.object({
    routineTaskId: z.uuidv4(),
    isDeleted: z.boolean().optional().default(false),
  }),
});

export type GetMyRoutineTaskByIdRequest = z.input<
  typeof GetMyRoutineTaskByIdRequestSchema
>;

export const GetMyRoutineTaskByIdResponseSchema = NotegicResponseSchema.extend({
  data: RoutineTaskDefinitionSchema,
  embedded: z.object({
    publicId: z.string(),
  }),
});

export type GetMyRoutineTaskByIdResponse = z.infer<
  typeof GetMyRoutineTaskByIdResponseSchema
>;

/* ============================== GetMyRoutineTasksByRoutineId ============================== */

export const GetMyRoutineTasksByRoutineIdRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: z.object({
      routineId: z.uuidv4(),
      areDeleted: z.boolean().optional().default(false),
    }),
  });

export type GetMyRoutineTasksByRoutineIdRequest = z.input<
  typeof GetMyRoutineTasksByRoutineIdRequestSchema
>;

export const GetMyRoutineTasksByRoutineIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.array(RoutineTaskDefinitionSchema),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type GetMyRoutineTasksByRoutineIdResponse = z.infer<
  typeof GetMyRoutineTasksByRoutineIdResponseSchema
>;

/* ============================== GetMyRoutineTasksByRoutineIds ============================== */

export const GetMyRoutineTasksByRoutineIdsRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: z.object({
      routineIds: z.array(z.uuidv4()).min(1).max(1024),
      areDeleted: z.boolean().optional().default(false),
    }),
  });

export type GetMyRoutineTasksByRoutineIdsRequest = z.input<
  typeof GetMyRoutineTasksByRoutineIdsRequestSchema
>;

export const GetMyRoutineTasksByRoutineIdsResponseSchema =
  NotegicResponseSchema.extend({
    data: z.array(RoutineTaskDefinitionSchema),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type GetMyRoutineTasksByRoutineIdsResponse = z.infer<
  typeof GetMyRoutineTasksByRoutineIdsResponseSchema
>;

/* ============================== GetAllMyRoutineTasks ============================== */

export const GetAllMyRoutineTasksRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: z
    .object({
      areDeleted: z.boolean().optional().default(false),
    })
    .optional()
    .default({ areDeleted: false }),
});

export type GetAllMyRoutineTasksRequest = z.input<
  typeof GetAllMyRoutineTasksRequestSchema
>;

export const GetAllMyRoutineTasksResponseSchema = NotegicResponseSchema.extend({
  data: z.array(RoutineTaskDefinitionSchema),
  embedded: z.object({
    publicId: z.string(),
  }),
});

export type GetAllMyRoutineTasksResponse = z.infer<
  typeof GetAllMyRoutineTasksResponseSchema
>;

/* ============================== Visualize Routine Task Charts ============================== */

export const VisualizeMyRoutineTaskPurposeCountRequestSchema =
  VisualizePermissionRequestSchema;
export type VisualizeMyRoutineTaskPurposeCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskPurposeCountRequestSchema
>;
export const VisualizeMyRoutineTaskPurposeCountResponseSchema =
  VisualizeResponseSchema;
export type VisualizeMyRoutineTaskPurposeCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskPurposeCountResponseSchema
>;

/* ============================== CreateRoutineTaskByRoutineId ============================== */

export const CreateRoutineTaskByRoutineIdRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    body: CreateRoutineTaskBodySchema,
  });

export type CreateRoutineTaskByRoutineIdRequest = z.input<
  typeof CreateRoutineTaskByRoutineIdRequestSchema
>;

export const CreateRoutineTaskByRoutineIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.object({
      id: z.uuidv4(),
      definitionVersion: z.number().int().positive().optional(),
      createdAt: z.coerce.date(),
    }),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type CreateRoutineTaskByRoutineIdResponse = z.infer<
  typeof CreateRoutineTaskByRoutineIdResponseSchema
>;

/* ============================== UpdateMyRoutineTaskById ============================== */

export const UpdateMyRoutineTaskByIdRequestSchema = NotegicRequestSchema.extend(
  {
    header: RequestHeaderSchema.optional(),
    body: z.object({
      routineTaskId: z.uuidv4(),
      expectedDefinitionVersion: z.number().int().positive().optional(),
      values: z
        .object({
          x: z.number().finite().min(-1000000).max(1000000),
          y: z.number().finite().min(-1000000).max(1000000),
          routineId: z.uuidv4(),
          title: ItemNameSchema,
          purpose: z.enum(AllRoutineTaskPurposes, {
            error: "validation.payloadPurpose",
          }),
          payload: RoutineTaskPayloadSizeSchema,
          priority: RoutineTaskPrioritySchema,
          maxAttempts: RoutineTaskMaxAttemptsSchema,
        })
        .partial()
        .superRefine((values, ctx) => {
          if (values.payload === undefined) return;
          const result =
            values.purpose === undefined
              ? RoutineTaskEditablePayloadSchema.safeParse(values.payload)
              : RoutineTaskPayloadSchema.safeParse({
                  purpose: values.purpose,
                  payload: values.payload,
                });
          if (!result.success) {
            for (const issue of result.error.issues) {
              ctx.addIssue({
                code: "custom",
                path:
                  values.purpose === undefined
                    ? ["payload", ...issue.path]
                    : issue.path,
                message: issue.message,
              });
            }
          }
        }),
      setNull: z.record(z.string(), z.boolean()).optional(),
    }),
  }
);

export type UpdateMyRoutineTaskByIdRequest = z.infer<
  typeof UpdateMyRoutineTaskByIdRequestSchema
>;

export const UpdateMyRoutineTaskByIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.object({
      updatedAt: z.coerce.date(),
      definitionVersion: z.number().int().positive().optional(),
    }),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type UpdateMyRoutineTaskByIdResponse = z.infer<
  typeof UpdateMyRoutineTaskByIdResponseSchema
>;

/* ============================== HardDeleteMyRoutineTaskById ============================== */

export const HardDeleteMyRoutineTaskByIdRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    body: z.object({
      routineTaskId: z.uuidv4(),
      expectedDefinitionVersion: z.number().int().positive().optional(),
    }),
  });

export type HardDeleteMyRoutineTaskByIdRequest = z.infer<
  typeof HardDeleteMyRoutineTaskByIdRequestSchema
>;

export const HardDeleteMyRoutineTaskByIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.object({
      deletedAt: z.coerce.date(),
      definitionVersion: z.number().int().positive().optional(),
    }),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type HardDeleteMyRoutineTaskByIdResponse = z.infer<
  typeof HardDeleteMyRoutineTaskByIdResponseSchema
>;

/* ============================== HardDeleteMyRoutineTasksByIds ============================== */

export const HardDeleteMyRoutineTasksByIdsRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    body: z.object({
      routineTaskIds: z.array(z.uuidv4()),
    }),
  });

export type HardDeleteMyRoutineTasksByIdsRequest = z.infer<
  typeof HardDeleteMyRoutineTasksByIdsRequestSchema
>;

export const HardDeleteMyRoutineTasksByIdsResponseSchema =
  NotegicResponseSchema.extend({
    data: z.object({
      deletedAt: z.coerce.date(),
    }),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type HardDeleteMyRoutineTasksByIdsResponse = z.infer<
  typeof HardDeleteMyRoutineTasksByIdsResponseSchema
>;
