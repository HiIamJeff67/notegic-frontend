import { NotegicError } from "@api/exceptions/errors";
import { z } from "zod";

/* ============================== Exception Definition ============================== */

export type ExceptionCode = number;
export type ExceptionPrefix = string;

export const ExceptionSubDomainCodeShiftAmount = 100000;
export const MaxExceptionCode = 99999999;
export const MinExceptionCode = 0;
export const ReservedExceptionCode = 100;

export function IsExceptionCode(exceptionCode: ExceptionCode): boolean {
  return exceptionCode >= MinExceptionCode && exceptionCode <= MaxExceptionCode;
}

const NotegicInternalExceptionSchema = z.object({
  code: z.number().int().positive(),
  prefix: z.string(),
  reason: z.string(),
  message: z.string(),
  status: z.number().int().positive(),
  details: z.any().optional(),
  origin: z.string().optional(),
  retryable: z.boolean().optional(),
});

const NotegicPublicExceptionSchema = z.object({
  reason: z.string(),
  domain: z.string(),
  operation: z.string(),
  message: z.string(),
  retryable: z.boolean(),
});

export const NotegicExceptionSchema = z.union([
  NotegicInternalExceptionSchema,
  NotegicPublicExceptionSchema,
]);

export type NotegicExceptionFields = z.infer<typeof NotegicExceptionSchema>;

export class NotegicException {
  public code: number;
  public prefix: string;
  public reason: string;
  public message: string;
  public status: number;
  public details?: any;
  public origin?: string;
  public retryable?: boolean;

  constructor(obj: unknown, httpStatus?: number) {
    const validated = NotegicExceptionSchema.parse(obj);
    const status =
      typeof httpStatus === "number" &&
      Number.isInteger(httpStatus) &&
      httpStatus >= 400 &&
      httpStatus <= 599
        ? httpStatus
        : undefined;
    this.reason = validated.reason;
    this.message = validated.message;
    this.retryable = validated.retryable;

    if ("code" in validated) {
      this.code = validated.code;
      this.prefix = validated.prefix;
      this.status = status ?? validated.status;
      this.details = validated.details;
      this.origin = validated.origin;
      return;
    }

    this.code = status ?? 500;
    this.prefix = validated.domain;
    this.status = status ?? 500;
  }

  static nullable(value: any): value is null | undefined {
    return value === null || value === undefined;
  }

  static validate(obj: any): NotegicExceptionFields {
    return NotegicExceptionSchema.parse(obj);
  }

  toJSON(): any {
    return {
      code: this.code,
      reason: this.reason,
      prefix: this.prefix,
      message: this.message,
      status: this.status,
      details: this.details,
      origin: this.origin,
      retryable: this.retryable,
    };
  }

  toString(): string {
    if (this.origin) {
      return `[${this.code}]${this.reason}: ${this.origin}`;
    }
    return `[${this.code}]${this.reason}: ${this.message}`;
  }

  log(errorMode: boolean = true): this {
    if (errorMode) {
      console.error(
        `[${this.code}]${this.reason}: ${this.message}${
          this.origin && `(${this.origin})`
        }`
      );
    } else {
      console.debug(
        `[${this.code}]${this.reason}: ${this.message}${
          this.origin && `(${this.origin})`
        }`
      );
    }

    return this;
  }

  equals(
    other: NotegicException,
    withMessage: boolean = false,
    withDetails: boolean = false,
    withError: boolean = false
  ): boolean {
    return (
      this.code === other.code &&
      this.reason === other.reason &&
      this.prefix === other.prefix &&
      (!withMessage || this.message === other.message) &&
      this.status === other.status &&
      (!withDetails || this.details === other.details) &&
      (!withError || this.origin === other.origin)
    );
  }
}

/* ============================== Error Instance with Exception ============================== */

const apiErrorBrand = Symbol.for("notegic/APIError");

export class NotegicAPIError extends NotegicError {
  private readonly [apiErrorBrand] = true;
  private readonly exception: NotegicException;

  // HMR and SSR can leave adapters and callers in different class/VM realms.
  static [Symbol.hasInstance](value: unknown): boolean {
    return (
      typeof value === "object" &&
      value !== null &&
      apiErrorBrand in value &&
      value[apiErrorBrand] === true &&
      "unWrap" in value &&
      NotegicExceptionSchema.safeParse(value.unWrap).success
    );
  }

  constructor(exception: NotegicException) {
    super(exception.reason, true, exception.message);
    this.name = "APIError";
    this.exception = exception;
    if (
      typeof window !== "undefined" &&
      isAuthenticationFailureReason(exception.reason)
    ) {
      window.dispatchEvent(new CustomEvent("notegic:auth-required"));
    }
  }

  get unWrap(): NotegicException {
    return this.exception;
  }

  get isResourceUnavailable(): boolean {
    return (
      [403, 404, 410].includes(this.exception.status) ||
      this.exception.reason === "NotFound"
    );
  }
}

export const authenticationFailureReasons = new Set([
  "Unauthorized",
  "InvalidDelegation",
  "InvalidSession",
  "InvalidCSRFToken",
  "SessionUnavailable",
  "RefreshFailed",
]);

export const isAuthenticationFailureReason = (reason: string): boolean =>
  authenticationFailureReasons.has(reason);

/* ============================== Some Reasons and Dictionaries ============================== */

/* 
  ### Note that we only list the Exception with `IsInternal = false` here 
*/

export const DatabaseExceptionReasons = {
  notFound: "NotFound",
  definitionConflict: "DefinitionConflict",
  rescheduleRequired: "RescheduleRequired",
  failedToCreate: "FailedToCreate",
  failedToUpdate: "FailedToUpdate",
  failedToDelete: "FailedToDelete",
};
export const APIExceptionReasons = {
  timeout: "Timeout",
};
export const GraphQLExceptionReasons = {};
export const TypeExceptionReasons = {
  invalidDto: "InvalidDto",
};
export const CommonExceptionReasons = {
  quotaExceeded: "QuotaExceeded",
};

export const ExceptionReasonDictionary = {
  client: {
    fetch: {
      networkRequired: "NetworkRequired",
      missingNetwork: "MissingNetwork",
      undefinedError: "undefinedError",
    },
    validation: {
      zodParsingFailed: "ZodParsingFailed",
      receivedUndefinedRequest: "ReceivedUndefinedRequest",
      inconsistentTokens: "InconsistentTokens",
    },
    localDatabase: {
      localDatabaseUnavailable: "LocalDatabaseUnavailable",
      invalidLoggedInUser: "InvalidLoggedInUser",
      notPermitted: "NotPermitted",
    },
    realtime: {
      missingWebSocketURL: "MissingWebSocketURL",
      invalidJsonFrame: "InvalidJsonFrame",
      invalidFrameShape: "InvalidFrameShape",
      unsupportedProtocolVersion: "UnsupportedProtocolVersion",
      missingFrameType: "MissingFrameType",
      missingReadyConnectionId: "MissingReadyConnectionId",
      missingPongRequestId: "MissingPongRequestId",
      missingErrorFrameFields: "MissingErrorFrameFields",
      unsupportedFrameType: "UnsupportedFrameType",
      unexpectedBinaryMessage: "UnexpectedBinaryMessage",
      unableToParseFrame: "UnableToParseFrame",
      invalidBinaryFrame: "InvalidBinaryFrame",
      missingSubscribedConnectorChannelId:
        "MissingSubscribedConnectorChannelId",
      missingChannelTicket: "MissingChannelTicket",
    },
  },
  auth: {
    ...APIExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
    wrongPassword: "WrongPassword",
    wrongAuthCode: "WrongAuthCode",
    loginBlockedDueToTryingTooManyTimes: "LoginBlockedDueToTryingTooManyTimes",
    authCodeBlockedDueToTryingTooManyTimes:
      "AuthCodeBlockedDueToTryingTooManyTimes",
    permissionDeniedDueToUserRole: "PermissionDeniedDueToUserRole",
    permissionDeniedDueToUserPlan: "PermissionDeniedDueToUserPlan",
    permissionDeniedDueToInvalidRequestOriginDomain:
      "PermissionDeniedDueToInvalidRequestOriginDomain",
    permissionDeniedDueToTooManyRequests:
      "PermissionDeniedDueToTooManyRequests",
    turnstileVerificationFailed: "TurnstileVerificationFailed",
    turnstileProviderUnavailable: "TurnstileProviderUnavailable",
  },
  user: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
    duplicateName: "DuplicateName",
    duplicateEmail: "DuplicateEmail",
  },
  userInfo: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
  },
  userSetting: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
    tooManyRequests: "TooManyRequests",
  },
  userAccount: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
  },
  usersToBadges: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
  },
  theme: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
  },
  badge: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
    ...GraphQLExceptionReasons,
    ...TypeExceptionReasons,
    ...CommonExceptionReasons,
  },
  search: {
    ...DatabaseExceptionReasons,
    ...APIExceptionReasons,
  },
  email: {
    ...APIExceptionReasons,
  },
};
