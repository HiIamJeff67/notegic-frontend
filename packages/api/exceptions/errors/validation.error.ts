import { NotegicException } from "@packages/api/exceptions";
import { NotegicError } from ".";

export class NotegicValidationError extends NotegicError {
  private readonly exception: NotegicException;

  constructor(exception: NotegicException) {
    super(exception.reason, true, exception.message);
    this.name = "ValidationError";
    this.exception = exception;
  }

  get unWrap(): NotegicException {
    return this.exception;
  }
}
