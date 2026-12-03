import {
  NotegicRequestSchema,
  NotegicResponseSchema,
} from "@api/interfaces/context.interface";
import { PrivateBlockSchema } from "@api/interfaces/types/block.type";
import { RequestHeaderSchema } from "@api/interfaces/types/requestHeader.type";
import { z } from "zod";

/* ============================== GetMyBlockById ============================== */

export const GetMyBlockByIdRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: z.object({
    blockId: z.uuidv4(),
  }),
});

export type GetMyBlockByIdRequest = z.infer<typeof GetMyBlockByIdRequestSchema>;

export const GetMyBlockByIdResponseSchema = NotegicResponseSchema.extend({
  data: PrivateBlockSchema,
  embedded: z.object({
    publicId: z.string(),
  }),
});

export type GetMyBlockByIdResponse = z.infer<
  typeof GetMyBlockByIdResponseSchema
>;

/* ============================== GetMyBlocksByIds ============================== */

export const GetMyBlocksByIdsRequestSchema = NotegicRequestSchema.extend({
  header: RequestHeaderSchema.optional(),
  param: z.object({
    blockIds: z.array(z.uuidv4()),
  }),
});

export type GetMyBlocksByIdsRequest = z.infer<
  typeof GetMyBlocksByIdsRequestSchema
>;

export const GetMyBlocksByIdsResponseSchema = NotegicResponseSchema.extend({
  data: z.array(PrivateBlockSchema),
  embedded: z.object({
    publicId: z.string(),
  }),
});

export type GetMyBlocksByIdsResponse = z.infer<
  typeof GetMyBlocksByIdsResponseSchema
>;

/* ============================== GetMyBlocksByBlockPackId ============================== */

export const GetMyBlocksByBlockPackIdRequestSchema =
  NotegicRequestSchema.extend({
    header: RequestHeaderSchema.optional(),
    param: z.object({
      blockPackId: z.uuidv4(),
    }),
  });

export type GetMyBlocksByBlockPackIdRequest = z.infer<
  typeof GetMyBlocksByBlockPackIdRequestSchema
>;

export const GetMyBlocksByBlockPackIdResponseSchema =
  NotegicResponseSchema.extend({
    data: z.array(PrivateBlockSchema),
    embedded: z.object({
      publicId: z.string(),
    }),
  });

export type GetMyBlocksByBlockPackIdResponse = z.infer<
  typeof GetMyBlocksByBlockPackIdResponseSchema
>;
