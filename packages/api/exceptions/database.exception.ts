import {
  DatabaseExceptionReasons,
  ExceptionCode,
  ExceptionPrefix,
  NotegicException,
} from "@api/exceptions";
import { StatusCodes } from "http-status-codes";

/* ============================== General Exceptions Definitions ============================== */
export class DatabaseException {
  static BaseCode: ExceptionCode;
  static Prefix: ExceptionPrefix;

  static NotFound(): NotegicException {
    return new NotegicException({
      code: this.BaseCode + 1,
      prefix: this.Prefix,
      reason: DatabaseExceptionReasons.notFound,
      message: `${this.Prefix} Not found`,
      status: StatusCodes.NOT_FOUND,
    });
  }

  static FailedToCreate(): NotegicException {
    return new NotegicException({
      code: this.BaseCode + 2,
      prefix: this.Prefix,
      reason: DatabaseExceptionReasons.failedToCreate,
      message: `Failed to create ${this.Prefix}`,
      status: StatusCodes.INTERNAL_SERVER_ERROR,
    });
  }

  static FailedToUpdate(): NotegicException {
    return new NotegicException({
      code: this.BaseCode + 3,
      prefix: this.Prefix,
      reason: DatabaseExceptionReasons.failedToUpdate,
      message: `Failed to update ${this.Prefix}`,
      status: StatusCodes.INTERNAL_SERVER_ERROR,
    });
  }

  static FailedToDelete(): NotegicException {
    return new NotegicException({
      code: this.BaseCode + 4,
      prefix: this.Prefix,
      reason: DatabaseExceptionReasons.failedToDelete,
      message: `Failed to delete ${this.Prefix}`,
      status: StatusCodes.INTERNAL_SERVER_ERROR,
    });
  }
}
