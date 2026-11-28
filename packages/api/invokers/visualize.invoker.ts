import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { ZodError, type ZodType } from "zod";

export async function invokeVisualizeQuery<TRequest, TResponse>(
  request: TRequest,
  requestSchema: ZodType<TRequest>,
  responseSchema: ZodType<TResponse>,
  func: (request: TRequest) => Promise<unknown>,
  operationName: string
): Promise<TResponse> {
  try {
    const validatedRequest = requestSchema.parse(request);
    const response = await func(validatedRequest);
    return responseSchema.parse(response);
  } catch (error) {
    console.error(`error happening in ${operationName}`, error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      );
    }
    if (error instanceof NotegicAPIError) {
      throw error;
    }
    if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }
    throw error;
  }
}
