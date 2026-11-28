import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import {
  CreateRoutineByStationIdRequest,
  CreateRoutineByStationIdRequestSchema,
  CreateRoutineByStationIdResponse,
  CreateRoutineByStationIdResponseSchema,
  CreateRoutinesByStationIdsRequest,
  CreateRoutinesByStationIdsRequestSchema,
  CreateRoutinesByStationIdsResponse,
  CreateRoutinesByStationIdsResponseSchema,
  DeleteMyRoutineByIdRequest,
  DeleteMyRoutineByIdRequestSchema,
  DeleteMyRoutineByIdResponse,
  DeleteMyRoutineByIdResponseSchema,
  DeleteMyRoutinesByIdsRequest,
  DeleteMyRoutinesByIdsRequestSchema,
  DeleteMyRoutinesByIdsResponse,
  DeleteMyRoutinesByIdsResponseSchema,
  GetMyRoutineByIdRequest,
  GetMyRoutineByIdRequestSchema,
  GetMyRoutineByIdResponse,
  GetMyRoutineByIdResponseSchema,
  GetMyRoutinesByStationIdRequest,
  GetMyRoutinesByStationIdRequestSchema,
  GetMyRoutinesByStationIdResponse,
  GetMyRoutinesByStationIdResponseSchema,
  GetMyRoutinesByTimeRangeRequest,
  GetMyRoutinesByTimeRangeRequestSchema,
  GetMyRoutinesByTimeRangeResponse,
  GetMyRoutinesByTimeRangeResponseSchema,
  HardDeleteMyRoutineByIdRequest,
  HardDeleteMyRoutineByIdRequestSchema,
  HardDeleteMyRoutineByIdResponse,
  HardDeleteMyRoutineByIdResponseSchema,
  HardDeleteMyRoutinesByIdsRequest,
  HardDeleteMyRoutinesByIdsRequestSchema,
  HardDeleteMyRoutinesByIdsResponse,
  HardDeleteMyRoutinesByIdsResponseSchema,
  LinkRoutineItemByIdRequest,
  LinkRoutineItemByIdRequestSchema,
  LinkRoutineItemByIdResponse,
  LinkRoutineItemByIdResponseSchema,
  LinkRoutineItemsByIdsRequest,
  LinkRoutineItemsByIdsRequestSchema,
  LinkRoutineItemsByIdsResponse,
  LinkRoutineItemsByIdsResponseSchema,
  LinkRoutineTagByIdRequest,
  LinkRoutineTagByIdRequestSchema,
  LinkRoutineTagByIdResponse,
  LinkRoutineTagByIdResponseSchema,
  LinkRoutineTagsByIdsRequest,
  LinkRoutineTagsByIdsRequestSchema,
  LinkRoutineTagsByIdsResponse,
  LinkRoutineTagsByIdsResponseSchema,
  LinkRoutineTaskByIdRequest,
  LinkRoutineTaskByIdRequestSchema,
  LinkRoutineTaskByIdResponse,
  LinkRoutineTaskByIdResponseSchema,
  LinkRoutineTasksByIdsRequest,
  LinkRoutineTasksByIdsRequestSchema,
  LinkRoutineTasksByIdsResponse,
  LinkRoutineTasksByIdsResponseSchema,
  RestoreMyRoutineByIdRequest,
  RestoreMyRoutineByIdRequestSchema,
  RestoreMyRoutineByIdResponse,
  RestoreMyRoutineByIdResponseSchema,
  RestoreMyRoutinesByIdsRequest,
  RestoreMyRoutinesByIdsRequestSchema,
  RestoreMyRoutinesByIdsResponse,
  RestoreMyRoutinesByIdsResponseSchema,
  UpdateMyRoutineByIdRequest,
  UpdateMyRoutineByIdRequestSchema,
  UpdateMyRoutineByIdResponse,
  UpdateMyRoutineByIdResponseSchema,
  UpdateMyRoutinesByIdsRequest,
  UpdateMyRoutinesByIdsRequestSchema,
  UpdateMyRoutinesByIdsResponse,
  UpdateMyRoutinesByIdsResponseSchema,
  type VisualizeMyRoutinePeriodCountRequest,
  VisualizeMyRoutinePeriodCountRequestSchema,
  type VisualizeMyRoutinePeriodCountResponse,
  VisualizeMyRoutinePeriodCountResponseSchema,
  type VisualizeMyRoutineScheduledEndAtCountRequest,
  VisualizeMyRoutineScheduledEndAtCountRequestSchema,
  type VisualizeMyRoutineScheduledEndAtCountResponse,
  VisualizeMyRoutineScheduledEndAtCountResponseSchema,
  type VisualizeMyRoutineScheduledStartAtCountRequest,
  VisualizeMyRoutineScheduledStartAtCountRequestSchema,
  type VisualizeMyRoutineScheduledStartAtCountResponse,
  VisualizeMyRoutineScheduledStartAtCountResponseSchema,
  type VisualizeMyRoutineStatusCountRequest,
  VisualizeMyRoutineStatusCountRequestSchema,
  type VisualizeMyRoutineStatusCountResponse,
  VisualizeMyRoutineStatusCountResponseSchema,
} from "@packages/api/interfaces/routine.interface";
import { parse } from "@packages/api/validation";
import { ZodError } from "zod";
import { invokeVisualizeQuery } from "./visualize.invoker";

export const queryFnVisualizeMyRoutineStatusCount = (
  request: VisualizeMyRoutineStatusCountRequest,
  func: (
    request: VisualizeMyRoutineStatusCountRequest
  ) => Promise<VisualizeMyRoutineStatusCountResponse>
): Promise<VisualizeMyRoutineStatusCountResponse> =>
  invokeVisualizeQuery(
    request,
    VisualizeMyRoutineStatusCountRequestSchema,
    VisualizeMyRoutineStatusCountResponseSchema,
    func,
    "queryFnVisualizeMyRoutineStatusCount"
  );

export const queryFnVisualizeMyRoutinePeriodCount = (
  request: VisualizeMyRoutinePeriodCountRequest,
  func: (
    request: VisualizeMyRoutinePeriodCountRequest
  ) => Promise<VisualizeMyRoutinePeriodCountResponse>
): Promise<VisualizeMyRoutinePeriodCountResponse> =>
  invokeVisualizeQuery(
    request,
    VisualizeMyRoutinePeriodCountRequestSchema,
    VisualizeMyRoutinePeriodCountResponseSchema,
    func,
    "queryFnVisualizeMyRoutinePeriodCount"
  );

export const queryFnVisualizeMyRoutineScheduledStartAtCount = (
  request: VisualizeMyRoutineScheduledStartAtCountRequest,
  func: (
    request: VisualizeMyRoutineScheduledStartAtCountRequest
  ) => Promise<VisualizeMyRoutineScheduledStartAtCountResponse>
): Promise<VisualizeMyRoutineScheduledStartAtCountResponse> =>
  invokeVisualizeQuery(
    request,
    VisualizeMyRoutineScheduledStartAtCountRequestSchema,
    VisualizeMyRoutineScheduledStartAtCountResponseSchema,
    func,
    "queryFnVisualizeMyRoutineScheduledStartAtCount"
  );

export const queryFnVisualizeMyRoutineScheduledEndAtCount = (
  request: VisualizeMyRoutineScheduledEndAtCountRequest,
  func: (
    request: VisualizeMyRoutineScheduledEndAtCountRequest
  ) => Promise<VisualizeMyRoutineScheduledEndAtCountResponse>
): Promise<VisualizeMyRoutineScheduledEndAtCountResponse> =>
  invokeVisualizeQuery(
    request,
    VisualizeMyRoutineScheduledEndAtCountRequestSchema,
    VisualizeMyRoutineScheduledEndAtCountResponseSchema,
    func,
    "queryFnVisualizeMyRoutineScheduledEndAtCount"
  );

export const queryFnGetMyRoutineById = async (
  request: GetMyRoutineByIdRequest,
  func: (request: GetMyRoutineByIdRequest) => Promise<GetMyRoutineByIdResponse>
): Promise<GetMyRoutineByIdResponse> => {
  try {
    const validatedRequest = GetMyRoutineByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyRoutineByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyRoutineById", error);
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

export const queryFnGetMyRoutinesByStationId = async (
  request: GetMyRoutinesByStationIdRequest,
  func: (
    request: GetMyRoutinesByStationIdRequest
  ) => Promise<GetMyRoutinesByStationIdResponse>
): Promise<GetMyRoutinesByStationIdResponse> => {
  try {
    const validatedRequest =
      GetMyRoutinesByStationIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyRoutinesByStationIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyRoutinesByStationId", error);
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

export const queryFnGetMyRoutinesByTimeRange = async (
  request: GetMyRoutinesByTimeRangeRequest,
  func: (
    request: GetMyRoutinesByTimeRangeRequest
  ) => Promise<GetMyRoutinesByTimeRangeResponse>
): Promise<GetMyRoutinesByTimeRangeResponse> => {
  try {
    const validatedRequest =
      GetMyRoutinesByTimeRangeRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return GetMyRoutinesByTimeRangeResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in queryFnGetMyRoutinesByTimeRange", error);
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

export const mutationFnCreateRoutineByStationId = async (
  request: CreateRoutineByStationIdRequest,
  func: (
    request: CreateRoutineByStationIdRequest
  ) => Promise<CreateRoutineByStationIdResponse>
): Promise<CreateRoutineByStationIdResponse> => {
  const validatedRequest = parse(
    CreateRoutineByStationIdRequestSchema,
    request
  );
  try {
    const response = await func(validatedRequest);
    return CreateRoutineByStationIdResponseSchema.parse(response);
  } catch (error) {
    console.error(
      "error happening in mutationFnCreateRoutineByStationId",
      error
    );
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

export const mutationFnCreateRoutinesByStationIds = async (
  request: CreateRoutinesByStationIdsRequest,
  func: (
    request: CreateRoutinesByStationIdsRequest
  ) => Promise<CreateRoutinesByStationIdsResponse>
): Promise<CreateRoutinesByStationIdsResponse> => {
  const validatedRequest = parse(
    CreateRoutinesByStationIdsRequestSchema,
    request
  );
  try {
    const response = await func(validatedRequest);
    return CreateRoutinesByStationIdsResponseSchema.parse(response);
  } catch (error) {
    console.error(
      "error happening in mutationFnCreateRoutinesByStationIds",
      error
    );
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

export const mutationFnUpdateMyRoutineById = async (
  request: UpdateMyRoutineByIdRequest,
  func: (
    request: UpdateMyRoutineByIdRequest
  ) => Promise<UpdateMyRoutineByIdResponse>
): Promise<UpdateMyRoutineByIdResponse> => {
  const validatedRequest = parse(UpdateMyRoutineByIdRequestSchema, request);
  try {
    const response = await func(validatedRequest);
    return UpdateMyRoutineByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnUpdateMyRoutineById", error);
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

export const mutationFnUpdateMyRoutinesByIds = async (
  request: UpdateMyRoutinesByIdsRequest,
  func: (
    request: UpdateMyRoutinesByIdsRequest
  ) => Promise<UpdateMyRoutinesByIdsResponse>
): Promise<UpdateMyRoutinesByIdsResponse> => {
  const validatedRequest = parse(UpdateMyRoutinesByIdsRequestSchema, request);
  try {
    const response = await func(validatedRequest);
    return UpdateMyRoutinesByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnUpdateMyRoutinesByIds", error);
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

export const mutationFnLinkRoutineTagById = async (
  request: LinkRoutineTagByIdRequest,
  func: (
    request: LinkRoutineTagByIdRequest
  ) => Promise<LinkRoutineTagByIdResponse>
): Promise<LinkRoutineTagByIdResponse> => {
  try {
    const validatedRequest = LinkRoutineTagByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineTagByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineTagById", error);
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

export const mutationFnLinkRoutineTagsByIds = async (
  request: LinkRoutineTagsByIdsRequest,
  func: (
    request: LinkRoutineTagsByIdsRequest
  ) => Promise<LinkRoutineTagsByIdsResponse>
): Promise<LinkRoutineTagsByIdsResponse> => {
  try {
    const validatedRequest = LinkRoutineTagsByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineTagsByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineTagsByIds", error);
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

export const mutationFnLinkRoutineTaskById = async (
  request: LinkRoutineTaskByIdRequest,
  func: (
    request: LinkRoutineTaskByIdRequest
  ) => Promise<LinkRoutineTaskByIdResponse>
): Promise<LinkRoutineTaskByIdResponse> => {
  try {
    const validatedRequest = LinkRoutineTaskByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineTaskByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineTaskById", error);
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

export const mutationFnLinkRoutineTasksByIds = async (
  request: LinkRoutineTasksByIdsRequest,
  func: (
    request: LinkRoutineTasksByIdsRequest
  ) => Promise<LinkRoutineTasksByIdsResponse>
): Promise<LinkRoutineTasksByIdsResponse> => {
  try {
    const validatedRequest = LinkRoutineTasksByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineTasksByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineTasksByIds", error);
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

export const mutationFnLinkRoutineItemById = async (
  request: LinkRoutineItemByIdRequest,
  func: (
    request: LinkRoutineItemByIdRequest
  ) => Promise<LinkRoutineItemByIdResponse>
): Promise<LinkRoutineItemByIdResponse> => {
  try {
    const validatedRequest = LinkRoutineItemByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineItemByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineItemById", error);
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

export const mutationFnLinkRoutineItemsByIds = async (
  request: LinkRoutineItemsByIdsRequest,
  func: (
    request: LinkRoutineItemsByIdsRequest
  ) => Promise<LinkRoutineItemsByIdsResponse>
): Promise<LinkRoutineItemsByIdsResponse> => {
  try {
    const validatedRequest = LinkRoutineItemsByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return LinkRoutineItemsByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnLinkRoutineItemsByIds", error);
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

export const mutationFnRestoreMyRoutineById = async (
  request: RestoreMyRoutineByIdRequest,
  func: (
    request: RestoreMyRoutineByIdRequest
  ) => Promise<RestoreMyRoutineByIdResponse>
): Promise<RestoreMyRoutineByIdResponse> => {
  try {
    const validatedRequest = RestoreMyRoutineByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return RestoreMyRoutineByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnRestoreMyRoutineById", error);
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

export const mutationFnRestoreMyRoutinesByIds = async (
  request: RestoreMyRoutinesByIdsRequest,
  func: (
    request: RestoreMyRoutinesByIdsRequest
  ) => Promise<RestoreMyRoutinesByIdsResponse>
): Promise<RestoreMyRoutinesByIdsResponse> => {
  try {
    const validatedRequest = RestoreMyRoutinesByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return RestoreMyRoutinesByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnRestoreMyRoutinesByIds", error);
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

export const mutationFnDeleteMyRoutineById = async (
  request: DeleteMyRoutineByIdRequest,
  func: (
    request: DeleteMyRoutineByIdRequest
  ) => Promise<DeleteMyRoutineByIdResponse>
): Promise<DeleteMyRoutineByIdResponse> => {
  try {
    const validatedRequest = DeleteMyRoutineByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return DeleteMyRoutineByIdResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnDeleteMyRoutineById", error);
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

export const mutationFnDeleteMyRoutinesByIds = async (
  request: DeleteMyRoutinesByIdsRequest,
  func: (
    request: DeleteMyRoutinesByIdsRequest
  ) => Promise<DeleteMyRoutinesByIdsResponse>
): Promise<DeleteMyRoutinesByIdsResponse> => {
  try {
    const validatedRequest = DeleteMyRoutinesByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return DeleteMyRoutinesByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error("error happening in mutationFnDeleteMyRoutinesByIds", error);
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

export const mutationFnHardDeleteMyRoutineById = async (
  request: HardDeleteMyRoutineByIdRequest,
  func: (
    request: HardDeleteMyRoutineByIdRequest
  ) => Promise<HardDeleteMyRoutineByIdResponse>
): Promise<HardDeleteMyRoutineByIdResponse> => {
  try {
    const validatedRequest =
      HardDeleteMyRoutineByIdRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return HardDeleteMyRoutineByIdResponseSchema.parse(response);
  } catch (error) {
    console.error(
      "error happening in mutationFnHardDeleteMyRoutineById",
      error
    );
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

export const mutationFnHardDeleteMyRoutinesByIds = async (
  request: HardDeleteMyRoutinesByIdsRequest,
  func: (
    request: HardDeleteMyRoutinesByIdsRequest
  ) => Promise<HardDeleteMyRoutinesByIdsResponse>
): Promise<HardDeleteMyRoutinesByIdsResponse> => {
  try {
    const validatedRequest =
      HardDeleteMyRoutinesByIdsRequestSchema.parse(request);
    const response = await func(validatedRequest);
    return HardDeleteMyRoutinesByIdsResponseSchema.parse(response);
  } catch (error) {
    console.error(
      "error happening in mutationFnHardDeleteMyRoutinesByIds",
      error
    );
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
