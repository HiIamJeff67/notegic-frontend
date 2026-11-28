import {
  ExceptionReasonDictionary,
  NotegicAPIError,
} from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import {
  type GetMeRequest,
  GetMeRequestSchema,
  type GetMeResponse,
  GetMeResponseSchema,
  type GetUserDataRequest,
  GetUserDataRequestSchema,
  type GetUserDataResponse,
  GetUserDataResponseSchema,
  type UpdateMeRequest,
  UpdateMeRequestSchema,
  type UpdateMeResponse,
  UpdateMeResponseSchema,
} from "@packages/api/interfaces/user.interface";
import { parse } from "@packages/api/validation";
import { ZodError } from "zod";

export const queryFnGetUserData = async (
  request: GetUserDataRequest,
  func: (request: GetUserDataRequest) => Promise<GetUserDataResponse>
): Promise<GetUserDataResponse> => {
  try {
    const validatedRequest = GetUserDataRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetUserDataResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetUserData", error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      );
    } else if (error instanceof NotegicAPIError) {
      switch (error.unWrap.reason) {
        case ExceptionReasonDictionary.user.notFound:
          throw new Error("error.apiError.getUser.failedToGetUser");
        default:
          throw error;
      }
    } else if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }

    throw error;
  }
};

export const queryFnGetMe = async (
  request: GetMeRequest,
  func: (request: GetMeRequest) => Promise<GetMeResponse>
): Promise<GetMeResponse> => {
  try {
    const validatedRequest = GetMeRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMeResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMe", error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      );
    } else if (error instanceof NotegicAPIError) {
      switch (error.unWrap.reason) {
        case ExceptionReasonDictionary.user.notFound:
          throw new Error("error.apiError.getUser.failedToGetUser");
        default:
          throw error;
      }
    } else if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }

    throw error;
  }
};

export const mutationFnUpdateMe = async (
  request: UpdateMeRequest,
  func: (request: UpdateMeRequest) => Promise<UpdateMeResponse>
): Promise<UpdateMeResponse> => {
  const validatedRequest = parse(UpdateMeRequestSchema, request);
  try {
    const response = await func(validatedRequest);
    return UpdateMeResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnUpdateMe", error);
    if (error instanceof ZodError) {
      throw new NotegicValidationError(
        ValidationClientException.ZodParsingFailed(error)
      ).setPresentation("validation.invalidResponse");
    } else if (error instanceof NotegicAPIError) {
      switch (error.unWrap.reason) {
        case ExceptionReasonDictionary.user.notFound:
          throw new Error("error.apiError.getUser.failedToGetUser");
        default:
          throw error;
      }
    } else if (error instanceof TypeError) {
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }

    throw error;
  }
};
