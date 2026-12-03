import { NotegicAPIError } from "@api/exceptions";
import { FetchClientExceptions } from "@api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@api/exceptions/errors/validation.error";
import {
  type SubmitFeedbackReportRequest,
  SubmitFeedbackReportRequestSchema,
  type SubmitFeedbackReportResponse,
  SubmitFeedbackReportResponseSchema,
} from "@api/interfaces/feedback.interface";
import { parse } from "@api/validation";
import { ZodError } from "zod";

export const mutationFnSubmitFeedbackReport = async (
  request: SubmitFeedbackReportRequest,
  func: (
    request: SubmitFeedbackReportRequest
  ) => Promise<SubmitFeedbackReportResponse>
): Promise<SubmitFeedbackReportResponse> => {
  const validatedRequest = parse(SubmitFeedbackReportRequestSchema, request);
  try {
    return SubmitFeedbackReportResponseSchema.parse(
      await func(validatedRequest)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      ).setPresentation("validation.invalidResponse");
    }
    if (error instanceof NotegicAPIError) throw error;
    if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }
    throw error;
  }
};
