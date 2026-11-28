import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { type Client, connectDefaultClient } from "@packages/api/local/client";
import { getQueryClient } from "@packages/api/queryClient";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { listen } from "@tauri-apps/api/event";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { sidecarDriver } from "../api/local/driver";
import { setAccessToken } from "../api/tokens/accessToken";
import { readNativeSession } from "../invocations/nativeAuth.invocation";
import { sidecarSession } from "../invocations/sidecar.invocation";

export type DesktopAccount = {
  publicId: string;
  name: string;
  displayName: string;
  email: string;
};

type NativeSession = DesktopAccount & {
  signedIn: boolean;
  offline?: boolean;
  accessToken: string;
};

type DesktopSessionValue = {
  client: Client | undefined;
  account: DesktopAccount | null;
  offline: boolean;
  setAccount: (account: DesktopAccount | null) => void;
};

const DesktopSessionContext = createContext<DesktopSessionValue | undefined>(
  undefined
);

export const DesktopSessionProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const [client, setClient] = useState<Client | undefined>();
  const [account, setAccountState] = useState<DesktopAccount | null>(null);
  const [offline, setOffline] = useState(false);
  const accountId = useRef<string | null>(null);

  const setAccount = useCallback((next: DesktopAccount | null) => {
    const publicId = next?.publicId ?? null;

    if (accountId.current !== publicId) getQueryClient().clear();

    accountId.current = publicId;

    if (next === null) {
      setAccessToken("");
      setOffline(false);
    }

    setAccountState(next);
  }, []);

  useEffect(() => {
    const subscription = listen<string>("native-auth-error", event => {
      toast.error(tError(event.payload, t));
    });

    return () => {
      void subscription.then(unlisten => unlisten());
    };
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void sidecarSession()
      .then(session => {
        if (!cancelled) setClient(connectDefaultClient(sidecarDriver(session)));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let revision = 0;

    const apply = (session: NativeSession) => {
      if (cancelled) return;

      if ((!session.signedIn && !session.offline) || !session.publicId) {
        setAccount(null);

        return;
      }

      setAccessToken(session.accessToken);
      setOffline(session.offline === true);
      setAccount({
        publicId: session.publicId,
        name: session.name,
        displayName: session.displayName,
        email: session.email,
      });
    };

    const subscription = listen<NativeSession>("native-session", event => {
      revision++;
      apply(event.payload);
    });

    const restore = async () => {
      if (cancelled) return;

      const requested = ++revision;

      try {
        const session = await readNativeSession();

        if (revision === requested) apply(session);
      } catch {
        // A transient refresh failure retains the current local session.
      }
    };

    void subscription.then(restore).catch(() => undefined);
    window.addEventListener("online", restore);

    return () => {
      cancelled = true;
      window.removeEventListener("online", restore);
      void subscription.then(unlisten => unlisten());
    };
  }, [setAccount]);

  return (
    <DesktopSessionContext.Provider
      value={{ client, account, offline, setAccount }}
    >
      {children}
    </DesktopSessionContext.Provider>
  );
};

export const useDesktopSession = () => {
  const session = useContext(DesktopSessionContext);

  if (session === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return session;
};
