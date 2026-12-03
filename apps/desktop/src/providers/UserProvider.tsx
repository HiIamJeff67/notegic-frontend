import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import {
  User,
  UserData,
  UserInfo,
} from "@packages/api/interfaces/types/user.type";
import type { UserQuota } from "@packages/api/interfaces/types/userQuota.type";
import toast from "@packages/components/toast/toast";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import React, {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";

import { useGetMe, useGetUserData } from "@/api/hooks/user.hook";
import { useGetMyInfo } from "@/api/hooks/userInfo.hook";
import { useGetMyQuota } from "@/api/hooks/userQuota.hook";
import { UserLocalSynchronizer } from "@/api/local/synchronizers/user.synchronizer";
import { useAppRouterActions } from "@/hooks/useAppRouter";
import { useLoading } from "@packages/components/hooks/useLoading";
import { useNetwork } from "@packages/hooks/useNetwork";
import { useTranslation } from "@packages/hooks/useTranslation";
import { logoutNative } from "@/invocations/nativeAuth.invocation";
import { useDesktopSession } from "@/providers/DesktopSessionProvider";

interface UserContextType {
  userData: UserData | null;
  setUserData: (userData: UserData | null) => void;
  updateUserData: (fields: Partial<UserData>) => boolean;
  fetchUserData: () => Promise<UserData>;

  user: User | null;
  setUser: (user: User | null) => void;
  updateUser: (fields: Partial<User>) => boolean;
  fetchUser: () => Promise<void>;

  userInfo: UserInfo | null;
  setUserInfo: (userInfo: UserInfo | null) => void;
  updateUserInfo: (fields: Partial<UserInfo>) => boolean;
  fetchUserInfo: () => Promise<void>;

  userQuota: UserQuota | null;
  fetchUserQuota: () => Promise<void>;

  logout: () => void;
}

// Vite retains this module-local value across HMR without retaining user state.
export const UserContext: React.Context<UserContextType | undefined> =
  import.meta.hot?.data.context ??
  createContext<UserContextType | undefined>(undefined);

if (import.meta.hot) import.meta.hot.data.context = UserContext;

export const UserProvider = ({
  children,
  autoFetchUserData = false,
}: {
  children: React.ReactNode;
  autoFetchUserData?: boolean;
}) => {
  const { t } = useTranslation();
  const session = useDesktopSession();
  const router = useAppRouterActions();
  const loadingManager = useLoading();
  const { isOnline } = useNetwork();

  const getUserDataQuerier = useGetUserData();
  const getMeQuerier = useGetMe();
  const getMyInfoQuerier = useGetMyInfo();
  const getMyQuotaQuerier = useGetMyQuota();

  const [userData, setUserData] = useState<UserData | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [userQuota, setUserQuota] = useState<UserQuota | null>(null);

  const logoutInFlightRef = useRef<Promise<void> | null>(null);
  const hasExpiredSessionRef = useRef(false);
  const hasAttemptedInitialUserDataFetchRef = useRef(false);
  const initialQuotaFetchUserPublicIdRef = useRef<string | null>(null);

  const logout = useCallback(async () => {
    if (logoutInFlightRef.current) {
      await logoutInFlightRef.current;

      return;
    }

    const task = (async () => {
      setUserData(null);
      setUser(null);
      setUserInfo(null);
      setUserQuota(null);
      initialQuotaFetchUserPublicIdRef.current = null;

      try {
        await UserLocalSynchronizer.clearLoggedIn();
        await logoutNative();
      } catch (error) {
        console.error(error);
      } finally {
        session.setAccount(null);
      }
    })();

    logoutInFlightRef.current = task;

    try {
      await task;
    } finally {
      logoutInFlightRef.current = null;
    }
  }, [isOnline, session.setAccount]);

  const expireSession = useCallback(async () => {
    if (hasExpiredSessionRef.current) return;

    hasExpiredSessionRef.current = true;

    try {
      await logout();
    } catch (error) {
      console.error("failed to notify the server about session expiry", error);
    } finally {
      if (
        !router.isSamePath(
          router.getCurrentPath(),
          WebURLPathDictionary.home
        ) &&
        !router.isSamePath(
          router.getCurrentPath(),
          WebURLPathDictionary.auth.login
        )
      ) {
        toast.error(t("workspace.notifications.sessionExpired"));
        router.push("/app/dashboard");
      }
    }
  }, [logout, router, t]);

  useEffect(() => {
    if (userData !== null) hasExpiredSessionRef.current = false;
  }, [userData]);

  const fetchUserData = useCallback(
    async () =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
          }

          const userAgent = navigator.userAgent;
          const response = await getUserDataQuerier.fetch({
            header: getClientRequestHeaders(userAgent),
            body: {},
          });
          setUserData(response.data);

          return response.data;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            throw error;
          if (!NetworkExceptions.isMissingNetworkError(error)) throw error;

          const localUser = await UserLocalSynchronizer.getLoggedInUser();

          if (!localUser || localUser.publicId !== session.account?.publicId) {
            throw new NotegicAPIError(FetchClientExceptions.NetworkRequired());
          }

          setUserData(localUser);

          return localUser;
        }
      }),
    [getUserDataQuerier, loadingManager, session.account?.publicId]
  );

  useEffect(() => {
    if (
      !autoFetchUserData ||
      hasAttemptedInitialUserDataFetchRef.current ||
      userData !== null
    ) {
      return;
    }

    hasAttemptedInitialUserDataFetchRef.current = true;

    void fetchUserData().catch(error => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error(error);
      const requiresLogin =
        NetworkExceptions.isMissingNetworkError(error) ||
        NetworkExceptions.isNetworkRequiredError(error);

      if (requiresLogin) {
        const path = router.getCurrentPath();

        if (
          !router.isSamePath(path, WebURLPathDictionary.home) &&
          !router.isSamePath(path, WebURLPathDictionary.auth.login)
        ) {
          router.push("/app/dashboard");
        }

        return;
      }
    });
  }, [autoFetchUserData, fetchUserData, router, userData]);

  const updateUserData = (fields: Partial<UserData>): boolean => {
    if (!isOnline) return false;

    if (userData === null) return false;

    setUserData(prev => (prev ? { ...prev, ...fields } : null));

    return userData !== null;
  };

  const fetchUser = useCallback(
    async () =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          if (!isOnline) return;

          const userAgent = navigator.userAgent;
          const response = await getMeQuerier.fetch({
            header: getClientRequestHeaders(userAgent),
          });

          setUser(response.data);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          console.error(error);
        }
      }),
    [getMeQuerier, isOnline, loadingManager]
  );

  const updateUser = (fields: Partial<User>): boolean => {
    if (!isOnline) return false;

    if (user === null) return false;

    setUser(prev => (prev ? { ...prev, ...fields } : null));

    return user !== null;
  };

  const fetchUserInfo = useCallback(
    async () =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          if (!isOnline) return;

          const userAgent = navigator.userAgent;
          const response = await getMyInfoQuerier.fetch({
            header: getClientRequestHeaders(userAgent),
          });

          setUserInfo(response.data);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          console.error(error);
        }
      }),
    [getMyInfoQuerier, isOnline, loadingManager]
  );

  const updateUserInfo = (fields: Partial<UserInfo>): boolean => {
    if (!isOnline) return false;

    if (userInfo === null) return false;

    setUserInfo(prev => (prev ? { ...prev, ...fields } : null));

    return userInfo !== null;
  };

  const fetchUserQuota = useCallback(
    async () =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          if (!isOnline) return;

          const userAgent = navigator.userAgent;
          const response = await getMyQuotaQuerier.fetch({
            header: getClientRequestHeaders(userAgent),
          });
          setUserQuota(response.data);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          console.error(error);
        }
      }),
    [getMyQuotaQuerier, isOnline, loadingManager]
  );

  useEffect(() => {
    if (userData === null) {
      initialQuotaFetchUserPublicIdRef.current = null;

      return;
    }

    if (initialQuotaFetchUserPublicIdRef.current === userData.publicId) {
      return;
    }

    initialQuotaFetchUserPublicIdRef.current = userData.publicId;
    setUserQuota(null);
    void fetchUserQuota();
  }, [fetchUserQuota, userData]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleAuthenticationRequired = () => {
      void expireSession();
    };

    window.addEventListener(
      "notegic:auth-required",
      handleAuthenticationRequired
    );

    return () =>
      window.removeEventListener(
        "notegic:auth-required",
        handleAuthenticationRequired
      );
  }, [expireSession]);

  const contextValue: UserContextType = {
    userData: userData,
    setUserData: setUserData,
    updateUserData: updateUserData,
    fetchUserData: fetchUserData,

    user: user,
    setUser: setUser,
    fetchUser: fetchUser,
    updateUser: updateUser,

    userInfo: userInfo,
    setUserInfo: setUserInfo,
    fetchUserInfo: fetchUserInfo,
    updateUserInfo: updateUserInfo,

    userQuota: userQuota,
    fetchUserQuota: fetchUserQuota,

    logout: logout,
  };

  return (
    <UserContext.Provider value={contextValue}>{children}</UserContext.Provider>
  );
};
