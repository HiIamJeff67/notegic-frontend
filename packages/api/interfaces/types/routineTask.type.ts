import { AllRoutineTaskPurposes } from "@api/interfaces/enums";
import {
  RoutineTaskPayloadSchema,
  RoutineTaskPayloadSizeSchema,
} from "@api/interfaces/types/routineTaskPayload.type";
import { ItemNameSchema } from "@api/interfaces/types/workspace.type";
import { parse } from "@api/validation";
import { z } from "zod";

export const RoutineTaskPrioritySchema = z
  .int32({ error: "validation.priority" })
  .min(0, { error: "validation.priority" })
  .max(100, { error: "validation.priority" });

export const RoutineTaskMaxAttemptsSchema = z
  .int32({ error: "validation.maxAttempts" })
  .min(1, { error: "validation.maxAttempts" })
  .max(20, { error: "validation.maxAttempts" });

export const RoutineTaskKinds = ["Start", "Action"] as const;
export type RoutineTaskKind = (typeof RoutineTaskKinds)[number];

const StartingNodePayloadSchema = z
  .object({
    schemaVersion: z.literal(1).optional(),
    description: z
      .string({ error: "validation.startDescription" })
      .max(1024, { error: "validation.startDescription" })
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const RoutineTaskEditablePayloadSchema =
  RoutineTaskPayloadSizeSchema.pipe(
    z.record(z.string(), z.unknown(), { error: "validation.payloadObject" })
  ).superRefine((payload, ctx) => {
    const result =
      payload?.purpose === undefined
        ? StartingNodePayloadSchema.safeParse(payload)
        : RoutineTaskPayloadSchema.safeParse({
            purpose: payload.purpose,
            payload,
          });
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",
          path: issue.path[0] === "payload" ? issue.path.slice(1) : issue.path,
          message: issue.message,
        });
      }
    }
  });

export const CreateRoutineTaskBodySchema = z
  .object({
    id: z.uuidv4().optional(),
    routineId: z.uuidv4(),
    kind: z.enum(RoutineTaskKinds).optional().default("Action"),
    x: z.number().finite().min(-1000000).max(1000000).optional().default(0),
    y: z.number().finite().min(-1000000).max(1000000).optional().default(0),
    expectedDefinitionVersion: z.number().int().positive().optional(),
    title: ItemNameSchema,
    purpose: z
      .enum(AllRoutineTaskPurposes, { error: "validation.payloadPurpose" })
      .optional(),
    payload: RoutineTaskPayloadSizeSchema,
    priority: RoutineTaskPrioritySchema,
    maxAttempts: RoutineTaskMaxAttemptsSchema,
  })
  .partial({
    priority: true,
    maxAttempts: true,
  })
  .superRefine((body, ctx) => {
    if (body.kind === "Start") {
      const result = StartingNodePayloadSchema.safeParse(body.payload);
      if (!result.success || body.purpose !== undefined)
        ctx.addIssue({
          code: "custom",
          message: result.success
            ? "validation.invalidInput"
            : (result.error.issues[0]?.message ?? "validation.invalidInput"),
          path: ["payload"],
        });
      return;
    }
    const result = RoutineTaskPayloadSchema.safeParse({
      purpose:
        body.purpose ?? (body.payload as Record<string, unknown>)?.purpose,
      payload: body.payload,
    });
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",
          path: issue.path,
          message: issue.message,
        });
      }
    }
  });

export const parseRoutineTaskDefinition = (
  input: z.input<typeof CreateRoutineTaskBodySchema>
) => {
  const body = parse(CreateRoutineTaskBodySchema, input);
  const { purpose: compatibilityPurpose, ...definition } = body;
  const purpose =
    body.kind === "Start"
      ? undefined
      : (compatibilityPurpose ?? body.payload.purpose);
  const payload =
    body.kind === "Start"
      ? {
          ...body.payload,
          schemaVersion: 1,
          isActive: body.payload.isActive ?? true,
        }
      : { ...body.payload, schemaVersion: 1, purpose };
  return { ...definition, payload };
};

export const RoutineTaskDefinitionSchema = z.object({
  id: z.uuidv4(),
  routineId: z.uuidv4(),
  kind: z.enum(RoutineTaskKinds).default("Action"),
  x: z.number().finite().default(0),
  y: z.number().finite().default(0),
  title: z.string(),
  payload: z.any(),
  priority: z.int32(),
  maxAttempts: z.int32(),
  previousRoutineTaskIds: z.array(z.uuidv4()),
  updatedAt: z.coerce.date(),
  createdAt: z.coerce.date(),
});
