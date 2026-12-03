import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import {
  NotificationSearchEdgeSchema,
  NotificationSearchPageInfoSchema,
} from "@api/interfaces/types/notification.type";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import { z } from "zod";

/* ============================== ListNotifications ============================== */

export const ListNotificationsRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: z.object({
    first: z.number().int().min(1).max(100).optional(),
    after: z.string().min(1).optional(),
  }),
});
export type ListNotificationsRequest = z.infer<
  typeof ListNotificationsRequestSchema
>;

export const ListNotificationsResponseSchema = NotegicResponseSchema.extend({
  data: z.object({
    searchEdges: z.array(NotificationSearchEdgeSchema),
    searchPageInfo: NotificationSearchPageInfoSchema,
    totalCount: z.number().int().nonnegative(),
    searchTime: z.number().nonnegative(),
  }),
});
export type ListNotificationsResponse = z.infer<
  typeof ListNotificationsResponseSchema
>;

/* ============================== GetUnreadNotificationCount ============================== */

export const GetUnreadNotificationCountRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
  });
export type GetUnreadNotificationCountRequest = z.infer<
  typeof GetUnreadNotificationCountRequestSchema
>;

export const GetUnreadNotificationCountResponseSchema =
  NotegicResponseSchema.extend({
    data: z.object({ count: z.number().int().nonnegative() }),
  });
export type GetUnreadNotificationCountResponse = z.infer<
  typeof GetUnreadNotificationCountResponseSchema
>;

const NotificationMutationHeaderSchema = z.object({
  userAgent: z.string().min(1).optional(),
  csrfToken: z.string(),
});

/* ============================== MarkNotificationsRead ============================== */

export const MarkNotificationsReadRequestSchema = NotegicRequestSchema.extend({
  header: NotificationMutationHeaderSchema,
  body: z.object({ notificationIds: z.array(z.uuid()).min(1) }),
});
export type MarkNotificationsReadRequest = z.infer<
  typeof MarkNotificationsReadRequestSchema
>;

export const MarkNotificationsReadResponseSchema = NotegicResponseSchema.extend(
  {
    data: z.object({ updatedCount: z.number().int().nonnegative() }),
  }
);
export type MarkNotificationsReadResponse = z.infer<
  typeof MarkNotificationsReadResponseSchema
>;

/* ============================== DeleteNotifications ============================== */

export const DeleteNotificationsRequestSchema = NotegicRequestSchema.extend({
  header: NotificationMutationHeaderSchema,
  body: z.object({ notificationIds: z.array(z.uuid()).min(1) }),
});
export type DeleteNotificationsRequest = z.infer<
  typeof DeleteNotificationsRequestSchema
>;

export const DeleteNotificationsResponseSchema = NotegicResponseSchema.extend({
  data: z.object({ deletedCount: z.number().int().nonnegative() }),
});
export type DeleteNotificationsResponse = z.infer<
  typeof DeleteNotificationsResponseSchema
>;
