import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@packages/api/interfaces/context.interface";
import { RequestHeaderSchema } from "@packages/api/interfaces/types/requestHeader.type";
import { z } from "zod";

export const FeedbackReportTypeSchema = z.enum([
  "bug",
  "feature_request",
  "other",
]);
export type FeedbackReportType = z.infer<typeof FeedbackReportTypeSchema>;

export const FeedbackBrowserContextSchema = z.object({
  locale: z.string().max(32),
  timeZone: z.string().max(64),
  platform: z.string().max(128),
  viewportWidth: z.number().int().min(0).max(10000),
  viewportHeight: z.number().int().min(0).max(10000),
});

/* ============================== SubmitFeedbackReport ============================== */

export const SubmitFeedbackReportRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.extend({
    idempotencyKey: z.uuid(),
  }),
  body: z.object({
    type: FeedbackReportTypeSchema,
    title: z
      .string({ error: "validation.feedbackTitle" })
      .trim()
      .min(1, { error: "validation.feedbackTitle" })
      .max(200, { error: "validation.feedbackTitle" }),
    description: z
      .string({ error: "validation.feedbackDescription" })
      .trim()
      .min(1, { error: "validation.feedbackDescription" })
      .max(10000, { error: "validation.feedbackDescription" }),
    route: z
      .string()
      .regex(/^\/[^?#\r\n]*$/)
      .max(255),
    browserContext: FeedbackBrowserContextSchema,
  }),
});
export type SubmitFeedbackReportRequest = z.infer<
  typeof SubmitFeedbackReportRequestSchema
>;

export const SubmitFeedbackReportResponseSchema = NotegicResponseSchema.extend({
  data: z.object({
    reportId: z.uuid(),
    status: z.string().min(1),
    createdAt: z.coerce.date(),
    replay: z.boolean(),
  }),
});
export type SubmitFeedbackReportResponse = z.infer<
  typeof SubmitFeedbackReportResponseSchema
>;
