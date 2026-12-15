import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { useContext } from "react";
import { SessionContext } from "@/providers/SessionProvider";

export const useSession = () => {
  const session = useContext(SessionContext);

  if (session === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return session;
};
