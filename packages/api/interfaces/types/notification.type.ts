import { z } from "zod";

// Keep this open-ended so a future backend notification type does not break
// the inbox. The renderer provides a neutral fallback for unknown values.
export const NotificationTypeSchema = z.string().min(1);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationPrioritySchema = z.enum([
  "low",
  "normal",
  "high",
  "critical",
]);
export type NotificationPriority = z.infer<typeof NotificationPrioritySchema>;

export const NotificationSchema = z.object({
  id: z.uuid(),
  recipientUserPublicId: z.uuid(),
  type: NotificationTypeSchema,
  priority: NotificationPrioritySchema,
  templateKey: z.string().min(1),
  templateVersion: z.number().int().positive(),
  payload: z.record(z.string(), z.any()),
  createdAt: z.coerce.date(),
  // The Gateway's Go DTO uses `omitempty` for nullable timestamps, so an
  // unread/active notification may omit these fields entirely.
  readAt: z.coerce.date().nullable().default(null),
  deletedAt: z.coerce.date().nullable().default(null),
  expiresAt: z.coerce.date().nullable().default(null),
});
export type Notification = z.infer<typeof NotificationSchema>;

export const NotificationSearchEdgeSchema = z.object({
  encodedSearchCursor: z.string(),
  node: NotificationSchema,
});
export type NotificationSearchEdge = z.infer<
  typeof NotificationSearchEdgeSchema
>;

export const NotificationSearchPageInfoSchema = z.object({
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
  startEncodedSearchCursor: z.string().nullable().optional(),
  endEncodedSearchCursor: z.string().nullable().optional(),
});
export type NotificationSearchPageInfo = z.infer<
  typeof NotificationSearchPageInfoSchema
>;
