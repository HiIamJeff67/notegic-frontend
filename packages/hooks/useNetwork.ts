import { useEffect, useState } from "react";

export const useNetwork = (readOnline?: () => Promise<boolean>) => {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    let active = true;
    let readVersion = 0;

    const updateNetworkStatus = () => {
      if (!readOnline) {
        setIsOnline(navigator.onLine !== false);
        return;
      }

      const version = ++readVersion;
      void readOnline()
        .then(online => {
          if (active && readVersion === version) setIsOnline(online);
        })
        .catch(() => {
          if (active && readVersion === version)
            setIsOnline(navigator.onLine !== false);
        });
    };

    const handleOffline = () => {
      if (readOnline) {
        updateNetworkStatus();
        return;
      }

      setIsOnline(false);
    };

    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", handleOffline);
    updateNetworkStatus();

    return () => {
      active = false;
      readVersion++;
      window.removeEventListener("online", updateNetworkStatus);
      window.removeEventListener("offline", handleOffline);
    };
  }, [readOnline]);

  return { isOnline };
};
