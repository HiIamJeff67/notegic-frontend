import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { useContext } from "react";
import { StationRoutineSidebarContext } from "./StationRoutineSidebarProvider";

export const useStationRoutineSidebar = () => {
  const value = useContext(StationRoutineSidebarContext);

  if (value === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return value;
};
