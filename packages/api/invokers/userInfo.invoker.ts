import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import {
  type GetMyInfoRequest,
  GetMyInfoRequestSchema,
  type GetMyInfoResponse,
  GetMyInfoResponseSchema,
  type UpdateMyInfoRequest,
  UpdateMyInfoRequestSchema,
  type UpdateMyInfoResponse,
  UpdateMyInfoResponseSchema,
} from "@packages/api/interfaces/userInfo.interface";
import { parse } from "@packages/api/validation";
import { ZodError } from "zod";

export const queryFnGetMyInfo = async (
  request: GetMyInfoRequest,
  func: (request: GetMyInfoRequest) => Promise<GetMyInfoResponse>
): Promise<GetMyInfoResponse> => {
  try {
    const validatedRequest = GetMyInfoRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyInfoResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyInfo", error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      );
    } else if (error instanceof NotegicAPIError) {
      switch (error.unWrap.reason) {
        default:
          throw error;
      }
    } else if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }
    throw error;
  }
};

export const mutationFnUpdateMyInfo = async (
  request: UpdateMyInfoRequest,
  func: (request: UpdateMyInfoRequest) => Promise<UpdateMyInfoResponse>
): Promise<UpdateMyInfoResponse> => {
  const validatedRequest = parse(UpdateMyInfoRequestSchema, request);
  try {
    const response = await func(validatedRequest);
    return UpdateMyInfoResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnUpdateMyInfo", error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      ).setPresentation("validation.invalidResponse");
    } else if (error instanceof NotegicAPIError) {
      switch (error.unWrap.reason) {
        default:
          throw error;
      }
    } else if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }
    throw error;
  }
};
