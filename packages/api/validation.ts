import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { z } from "zod";

// Validate before transport, offline persistence or draft mutation.
export const parse = <Schema extends z.ZodType>(
  schema: Schema,
  request: unknown
): z.output<Schema> => {
  const result = schema.safeParse(request);
  if (!result.success) {
    throw new NotegicValidationError(
      ValidationClientException.ZodParsingFailed(result.error)
    ).setPresentation(
      result.error.issues[0]?.message ?? "validation.invalidInput"
    );
  }
  return result.data;
};
