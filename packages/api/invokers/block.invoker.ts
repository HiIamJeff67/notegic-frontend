import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import {
  type GetMyBlockByIdRequest,
  GetMyBlockByIdRequestSchema,
  GetMyBlockByIdResponse,
  GetMyBlockByIdResponseSchema,
  type GetMyBlocksByBlockPackIdRequest,
  GetMyBlocksByBlockPackIdRequestSchema,
  GetMyBlocksByBlockPackIdResponse,
  GetMyBlocksByBlockPackIdResponseSchema,
  type GetMyBlocksByIdsRequest,
  GetMyBlocksByIdsRequestSchema,
  GetMyBlocksByIdsResponse,
  GetMyBlocksByIdsResponseSchema,
} from "@packages/api/interfaces/block.interface";
import { ZodError } from "zod";

export const queryFnGetMyBlockById = async (
  request: GetMyBlockByIdRequest,
  func: (request: GetMyBlockByIdRequest) => Promise<GetMyBlockByIdResponse>
): Promise<GetMyBlockByIdResponse> => {
  try {
    const validatedRequest = GetMyBlockByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyBlockByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyBlockById", error);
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

export const queryFnGetMyBlocksByIds = async (
  request: GetMyBlocksByIdsRequest,
  func: (request: GetMyBlocksByIdsRequest) => Promise<GetMyBlocksByIdsResponse>
): Promise<GetMyBlocksByIdsResponse> => {
  try {
    const validatedRequest = GetMyBlocksByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyBlocksByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyBlocksByIds", error);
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

export const queryFnGetMyBlocksByBlockPackId = async (
  request: GetMyBlocksByBlockPackIdRequest,
  func: (
    request: GetMyBlocksByBlockPackIdRequest
  ) => Promise<GetMyBlocksByBlockPackIdResponse>
): Promise<GetMyBlocksByBlockPackIdResponse> => {
  try {
    const validatedRequest =
      GetMyBlocksByBlockPackIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyBlocksByBlockPackIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyBlocksByBlockPackId", error);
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
