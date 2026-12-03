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
