import { useTranslation } from "@packages/hooks/useTranslation";
import {
  dateToTimeString,
  timeStringToDate,
} from "@packages/lib/time/timeString";
import TimePicker from "@packages/components/commons/TimePicker/TimePicker";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import {
  Section,
  SettingRow,
  SwitchRow,
} from "@/pages/app/setting/preferences/tabs/PreferenceRows";

interface NotificationsTabProps {
  layout?: "panel" | "article";
}

const NotificationsTab = ({ layout = "panel" }: NotificationsTabProps) => {
  const {
    preferences,
    notificationPermission,
    requestNotificationPermission,
    updatePreference,
  } = useLocalPreferences();
  const { t } = useTranslation();

  const updateDesktopNotifications = async (checked: boolean) => {
    if (!checked) {
      updatePreference("desktopNotifications", false);
      return;
    }

    if (notificationPermission === "granted") {
      updatePreference("desktopNotifications", true);
      return;
    }

    await requestNotificationPermission();
  };

  return (
    <div>
      <Section article={layout === "article"}>
        <SwitchRow
          title={t("settingsPage.preferences.notifications.desktop")}
          description={t(
            "settingsPage.preferences.notifications.desktopDescription"
          )}
          checked={preferences.desktopNotifications}
          onCheckedChange={checked => void updateDesktopNotifications(checked)}
        />
        <SwitchRow
          title={t("settingsPage.preferences.notifications.routine")}
          description={t(
            "settingsPage.preferences.notifications.routineDescription"
          )}
          checked={preferences.routineNudges}
          onCheckedChange={checked =>
            updatePreference("routineNudges", checked)
          }
        />
        <SwitchRow
          title={t("settingsPage.preferences.notifications.sync")}
          description={t(
            "settingsPage.preferences.notifications.syncDescription"
          )}
          checked={preferences.syncNotifications}
          onCheckedChange={checked =>
            updatePreference("syncNotifications", checked)
          }
        />
        <SwitchRow
          title={t("settingsPage.preferences.notifications.quietMode")}
          description={t(
            "settingsPage.preferences.notifications.quietModeDescription"
          )}
          checked={preferences.quietMode}
          onCheckedChange={checked => updatePreference("quietMode", checked)}
        />
        <SettingRow
          title={t("settingsPage.preferences.notifications.quietRange")}
          description={t(
            "settingsPage.preferences.notifications.quietRangeDescription"
          )}
          hideSeparator
        >
          <div className="flex items-center gap-2">
            <TimePicker
              value={timeStringToDate(preferences.quietModeStart)}
              onValueChange={value => {
                if (!value) return;
                updatePreference("quietModeStart", dateToTimeString(value));
              }}
              disabled={!preferences.quietMode}
              placeholder={t(
                "settingsPage.preferences.notifications.startTime"
              )}
              className="w-32"
            />
            <span className="text-xs text-muted-foreground">
              {t("settingsPage.preferences.notifications.to")}
            </span>
            <TimePicker
              value={timeStringToDate(preferences.quietModeEnd)}
              onValueChange={value => {
                if (!value) return;
                updatePreference("quietModeEnd", dateToTimeString(value));
              }}
              disabled={!preferences.quietMode}
              placeholder={t("settingsPage.preferences.notifications.endTime")}
              className="w-32"
            />
          </div>
        </SettingRow>
      </Section>
    </div>
  );
};

export default NotificationsTab;
