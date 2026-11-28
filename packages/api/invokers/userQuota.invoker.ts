import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import {
  GetMyQuotaRequest,
  GetMyQuotaRequestSchema,
  GetMyQuotaResponse,
  GetMyQuotaResponseSchema,
} from "@packages/api/interfaces/userQuota.interface";
import { ZodError } from "zod";

export const queryFnGetMyQuota = async (
  request: GetMyQuotaRequest,
  func: (request: GetMyQuotaRequest) => Promise<GetMyQuotaResponse>
): Promise<GetMyQuotaResponse> => {
  try {
    const validatedRequest = GetMyQuotaRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyQuotaResponseSchema.parse(response);
  } catch (error) {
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
};
