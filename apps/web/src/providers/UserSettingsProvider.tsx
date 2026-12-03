import {
  UserSettingDensity,
  UserSettingStartSurface,
} from "@packages/api/interfaces/enums";
import type { UserSetting } from "@packages/api/interfaces/types/userSetting.type";
import { queryFnGetMySetting } from "@packages/api/invokers/userSetting.invoker";
import type {
  Density,
  PreferenceChangeListener,
  StartSurface,
} from "@packages/hooks/providers/LocalPreferencesProvider";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { useNetwork } from "@packages/hooks/useNetwork";
import {
  AllLanguageData,
  LanguageKeyMap,
} from "@packages/i18n/availableLanguages";
import {
  minutesToTimeString,
  timeToMinutes,
} from "@packages/lib/time/timeString";
import { useEffect, useRef } from "react";
import {
  getClientMutationHeaders,
  getClientRequestHeaders,
} from "@/api/functions/headers/clientHeaders";
import { isVirtualMode } from "@/api/functions/helpers/availability";
import { GetMySetting } from "@/api/functions/userSetting.serverFn";
import { useUpdateMySetting } from "@/api/hooks/userSetting.hook";
import { UserSettingLocalSynchronizer } from "@/api/local/synchronizers/userSetting.synchronizer";
import { useUser } from "@/hooks/useUser";
import i18n from "@/i18n";

export const UserSettingsProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { userData } = useUser();
  const { isOnline } = useNetwork();
  const { updatePreference, subscribePreferenceChanges } =
    useLocalPreferences();
  const { mutate: updateSetting } = useUpdateMySetting();
  const userPublicId = userData?.publicId;
  const localRevision = useRef(0);
  const currentSettings = useRef<Partial<UserSetting>>({});
  const pendingLanguageChanges = useRef(new Map<string, number>());
  const applyingRemoteSettings = useRef(false);

  useEffect(() => {
    const listener: PreferenceChangeListener = (key, value) => {
      if (applyingRemoteSettings.current || !userPublicId) return;
      let values: Partial<UserSetting> | null = null;
      switch (key) {
        case "density":
          values = {
            density: {
              comfortable: UserSettingDensity.Comfortable,
              balanced: UserSettingDensity.Balanced,
              compact: UserSettingDensity.Compact,
            }[value as Density],
          };
          break;
        case "startSurface":
          values = {
            startSurface: {
              dashboard: UserSettingStartSurface.Dashboard,
              routines: UserSettingStartSurface.Routines,
            }[value as StartSurface],
          };
          break;
        case "reduceMotion":
          values = { reduceMotion: value as boolean };
          break;
        case "lineWrap":
          values = { lineWrap: value as boolean };
          break;
        case "quickInsert":
          values = { quickInsert: value as boolean };
          break;
        case "privatePreviews":
          values = { privatePreviews: value as boolean };
          break;
        case "routineNudges":
          values = { routineNudges: value as boolean };
          break;
        case "syncNotifications":
          values = { syncNotifications: value as boolean };
          break;
        case "quietMode":
          values = { quietMode: value as boolean };
          break;
        case "quietModeStart":
        case "quietModeEnd": {
          const minutes = timeToMinutes(value as string);
          if (minutes === null) return;
          values =
            key === "quietModeStart"
              ? { quietModeStartMinute: minutes }
              : { quietModeEndMinute: minutes };
          break;
        }
      }
      if (!values) return;
      if (
        Object.entries(values).every(
          ([field, next]) =>
            currentSettings.current[field as keyof UserSetting] === next
        )
      )
        return;
      localRevision.current++;
      Object.assign(currentSettings.current, values);
      void UserSettingLocalSynchronizer.syncUpdateMySetting(
        userPublicId,
        values
      ).catch(error => {
        console.error("Failed to cache user settings.", error);
      });
      if (!isOnline || isVirtualMode()) return;
      updateSetting({
        header: getClientMutationHeaders(),
        body: { values },
      });
    };

    return subscribePreferenceChanges(listener);
  }, [isOnline, subscribePreferenceChanges, updateSetting, userPublicId]);

  useEffect(() => {
    if (!userPublicId) return;
    currentSettings.current = {};
    const revision = localRevision.current;
    let cancelled = false;
    const controller = new AbortController();
    const applySetting = (setting: UserSetting) => {
      if (cancelled || revision !== localRevision.current) return;
      currentSettings.current = { ...setting };
      const language = LanguageKeyMap[setting.language]?.code ?? "en";
      if (i18n.language !== language) {
        const pending = pendingLanguageChanges.current;
        pending.set(language, (pending.get(language) ?? 0) + 1);
        void i18n
          .changeLanguage(language)
          .catch(error => {
            console.error("Failed to apply user language.", error);
          })
          .finally(() => {
            const remaining = (pending.get(language) ?? 1) - 1;
            if (remaining) pending.set(language, remaining);
            else pending.delete(language);
          });
      }
      applyingRemoteSettings.current = true;
      try {
        updatePreference(
          "density",
          {
            [UserSettingDensity.Comfortable]: "comfortable",
            [UserSettingDensity.Balanced]: "balanced",
            [UserSettingDensity.Compact]: "compact",
          }[setting.density] as Density
        );
        updatePreference(
          "startSurface",
          {
            [UserSettingStartSurface.Dashboard]: "dashboard",
            [UserSettingStartSurface.Routines]: "routines",
          }[setting.startSurface] as StartSurface
        );
        updatePreference("reduceMotion", setting.reduceMotion);
        updatePreference("lineWrap", setting.lineWrap);
        updatePreference("quickInsert", setting.quickInsert);
        updatePreference("privatePreviews", setting.privatePreviews);
        updatePreference("routineNudges", setting.routineNudges);
        updatePreference("syncNotifications", setting.syncNotifications);
        updatePreference("quietMode", setting.quietMode);
        updatePreference(
          "quietModeStart",
          minutesToTimeString(setting.quietModeStartMinute)
        );
        updatePreference(
          "quietModeEnd",
          minutesToTimeString(setting.quietModeEndMinute)
        );
      } finally {
        applyingRemoteSettings.current = false;
      }
    };
    void (async () => {
      try {
        const setting =
          await UserSettingLocalSynchronizer.getMySetting(userPublicId);
        if (setting) applySetting(setting);
      } catch (error) {
        console.error("Failed to load cached user settings.", error);
      }
      if (cancelled || !isOnline || isVirtualMode()) return;
      try {
        const response = await queryFnGetMySetting(
          { header: getClientRequestHeaders() },
          GetMySetting,
          controller.signal
        );
        if (cancelled || revision !== localRevision.current) return;
        applySetting(response.data);
        await UserSettingLocalSynchronizer.syncGetMySetting(response);
      } catch {
        // Keep local preferences; a failed load must not start another request.
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isOnline, updatePreference, userPublicId]);

  useEffect(() => {
    const onLanguageChanged = (language: string) => {
      const languageValue = AllLanguageData.find(
        item => item.code === language
      )?.key;
      if (!languageValue || !userPublicId) return;
      if (pendingLanguageChanges.current.has(language)) return;
      if (currentSettings.current.language === languageValue) return;
      localRevision.current++;
      currentSettings.current.language = languageValue;
      void UserSettingLocalSynchronizer.syncUpdateMySetting(userPublicId, {
        language: languageValue,
      }).catch(error => {
        console.error("Failed to cache user language.", error);
      });
      if (!isOnline) return;
      updateSetting({
        header: getClientMutationHeaders(),
        body: { values: { language: languageValue } },
      });
    };

    i18n.on("languageChanged", onLanguageChanged);
    return () => i18n.off("languageChanged", onLanguageChanged);
  }, [isOnline, updateSetting, userPublicId]);

  return children;
};
