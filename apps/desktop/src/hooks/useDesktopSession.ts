import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { useContext } from "react";
import { DesktopSessionContext } from "@/providers/DesktopSessionProvider";

export const useDesktopSession = () => {
  const session = useContext(DesktopSessionContext);

  if (session === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return session;
};
