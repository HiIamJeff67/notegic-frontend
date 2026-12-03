import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import { UserSettingSchema } from "@api/interfaces/types/userSetting.type";
import { z } from "zod";
import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";

/* ============================== GetMySetting ============================== */

export const GetMySettingRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
});

export type GetMySettingRequest = z.infer<typeof GetMySettingRequestSchema>;

export const GetMySettingResponseSchema = NotegicResponseSchema.extend({
  data: UserSettingSchema,
  embedded: z.object({ publicId: z.string() }),
});

export type GetMySettingResponse = z.infer<typeof GetMySettingResponseSchema>;

/* ============================== UpdateMySetting ============================== */

export const UpdateMySettingRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  body: z.object({
    values: UserSettingSchema.partial(),
    setNull: z.record(z.string(), z.boolean()).optional(),
  }),
});

export type UpdateMySettingRequest = z.infer<
  typeof UpdateMySettingRequestSchema
>;

export const UpdateMySettingResponseSchema = NotegicResponseSchema.extend({
  data: z.object({ updatedAt: z.coerce.date() }),
  embedded: z.object({ publicId: z.string() }),
});

export type UpdateMySettingResponse = z.infer<
  typeof UpdateMySettingResponseSchema
>;
