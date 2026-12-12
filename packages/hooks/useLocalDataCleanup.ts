import { ValidationClientException } from "@api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@api/exceptions/errors/validation.error";
import { LocalDataCleanupContext } from "@hooks/providers/LocalDataCleanupProvider";
import { useContext } from "react";

export const useLocalDataCleanup = () => {
  const value = useContext(LocalDataCleanupContext);

  if (value === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return value;
};
