import { z } from "zod";

export const PrivateBlockSchema = z.object({
  id: z.uuidv4(),
  blockPackId: z.uuidv4(),
  parentBlockId: z.uuidv4().nullable(),
  prevBlockId: z.uuidv4().nullable(),
  nextBlockId: z.uuidv4().nullable(),
  type: z.string(),
  props: z.any(),
  content: z.any(),
  updatedAt: z.coerce.date(),
  createdAt: z.coerce.date(),
});

export type PrivateBlock = z.infer<typeof PrivateBlockSchema>;
