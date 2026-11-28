import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { useContext } from "react";
import { StationRoutineInspectorContext } from "./StationRoutineInspectorProvider";

export const useStationRoutineInspector = () => {
  const value = useContext(StationRoutineInspectorContext);

  if (value === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return value;
};
