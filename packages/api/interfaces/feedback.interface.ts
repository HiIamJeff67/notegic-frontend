import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import {
  FeedbackBrowserContextSchema,
  FeedbackReportTypeSchema,
} from "@api/interfaces/types/feedback.type";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import { z } from "zod";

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
