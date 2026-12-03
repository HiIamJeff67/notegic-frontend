import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import {
  TwoDimensionalDataSchema,
  VisualizePermissionParamSchema,
  VisualizeTimeBucketParamSchema,
} from "@api/interfaces/types/visualize.type";
import { z } from "zod";

/* ============================== VisualizePermission ============================== */

export const VisualizePermissionRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: VisualizePermissionParamSchema,
});

/* ============================== VisualizeTimeBucket ============================== */

export const VisualizeTimeBucketRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: VisualizeTimeBucketParamSchema,
});

export const VisualizeResponseSchema = NotegicResponseSchema.extend({
  data: TwoDimensionalDataSchema,
});
