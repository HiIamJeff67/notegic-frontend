import { ValidationClientException } from "@api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@api/exceptions/errors/validation.error";
import { useContext } from "react";
import { StationRoutineInspectorContext } from "@hooks/providers/StationRoutineInspectorProvider";

export const useStationRoutineInspector = () => {
  const value = useContext(StationRoutineInspectorContext);

  if (value === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return value;
};
