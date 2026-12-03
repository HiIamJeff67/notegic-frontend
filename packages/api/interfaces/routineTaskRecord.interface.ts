import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import { AllAccessControlPermissions } from "@api/interfaces/enums";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import { RoutineTaskRecordSchema } from "@api/interfaces/types/routineTaskRecord.type";
import { TwoDimensionalDataSchema } from "@api/interfaces/types/visualize.type";
import { z } from "zod";

/* ============================== GetMyRoutineTaskRecordsByRoutineTaskId ============================== */

export const GetMyRoutineTaskRecordsByRoutineTaskIdRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: z.object({
      routineTaskId: z.uuidv4(),
      limit: z.number().int().min(1).max(500).optional(),
    }),
  });

export type GetMyRoutineTaskRecordsByRoutineTaskIdRequest = z.infer<
  typeof GetMyRoutineTaskRecordsByRoutineTaskIdRequestSchema
>;

export const GetMyRoutineTaskRecordsByRoutineTaskIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.array(RoutineTaskRecordSchema),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type GetMyRoutineTaskRecordsByRoutineTaskIdResponse = z.infer<
  typeof GetMyRoutineTaskRecordsByRoutineTaskIdResponseSchema
>;

const RoutineTaskRecordVisualizeParamSchema = z.object({
  permission: z.enum(AllAccessControlPermissions),
  routineTaskIds: z.array(z.uuidv4()).optional(),
});

const RoutineTaskRecordVisualizeTimeBucketParamSchema =
  RoutineTaskRecordVisualizeParamSchema.extend({
    timeHourUnit: z.coerce.number().int().min(1),
    queryRangeStartedAt: z.coerce.date(),
    queryRangeEndedAt: z.coerce.date(),
  }).refine(
    param => param.queryRangeEndedAt > param.queryRangeStartedAt,
    "queryRangeEndedAt must be after queryRangeStartedAt"
  );

/* ============================== VisualizeMyRoutineTaskRecordCount ============================== */

export const VisualizeMyRoutineTaskRecordCountRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: RoutineTaskRecordVisualizeParamSchema,
  });

/* ============================== VisualizeMyRoutineTaskRecordTimeCount ============================== */

export const VisualizeMyRoutineTaskRecordTimeCountRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: RoutineTaskRecordVisualizeTimeBucketParamSchema,
  });

export const VisualizeMyRoutineTaskRecordCountResponseSchema =
  NotegicResponseSchema.extend({
    data: TwoDimensionalDataSchema,
  });
export const VisualizeMyRoutineTaskRecordStatusCountResponseSchema =
  VisualizeMyRoutineTaskRecordCountResponseSchema;
export const VisualizeMyRoutineTaskRecordPurposeCountResponseSchema =
  VisualizeMyRoutineTaskRecordCountResponseSchema;
export const VisualizeMyRoutineTaskRecordScheduledAtCountResponseSchema =
  VisualizeMyRoutineTaskRecordCountResponseSchema;
export const VisualizeMyRoutineTaskRecordActualStartedAtCountResponseSchema =
  VisualizeMyRoutineTaskRecordCountResponseSchema;
export const VisualizeMyRoutineTaskRecordActualEndedAtCountResponseSchema =
  VisualizeMyRoutineTaskRecordCountResponseSchema;

export type VisualizeMyRoutineTaskRecordStatusCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountRequestSchema
>;
export type VisualizeMyRoutineTaskRecordStatusCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountResponseSchema
>;
export type VisualizeMyRoutineTaskRecordPurposeCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountRequestSchema
>;
export type VisualizeMyRoutineTaskRecordPurposeCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountResponseSchema
>;
export type VisualizeMyRoutineTaskRecordScheduledAtCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskRecordTimeCountRequestSchema
>;
export type VisualizeMyRoutineTaskRecordScheduledAtCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountResponseSchema
>;
export type VisualizeMyRoutineTaskRecordActualStartedAtCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskRecordTimeCountRequestSchema
>;
export type VisualizeMyRoutineTaskRecordActualStartedAtCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountResponseSchema
>;
export type VisualizeMyRoutineTaskRecordActualEndedAtCountRequest = z.infer<
  typeof VisualizeMyRoutineTaskRecordTimeCountRequestSchema
>;
export type VisualizeMyRoutineTaskRecordActualEndedAtCountResponse = z.infer<
  typeof VisualizeMyRoutineTaskRecordCountResponseSchema
>;
