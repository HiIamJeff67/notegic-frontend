import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { useTranslation } from "@packages/hooks/useTranslation";
import { useEffect } from "react";
import { useLocalPreferences } from "@/hooks/useLocalPreferences";
import {
  AppearanceSettings,
  DashboardSettings,
  EditorSettings,
} from "@/pages/app/setting/preferences/PreferencesPageContent";
import FeedbackTab from "@/pages/app/setting/preferences/tabs/FeedbackTab";
import { SettingRow } from "@/pages/app/setting/preferences/tabs/PreferenceRows";

export default function PreferencesPage({
  displayMode = "page",
  initialSection,
}: {
  displayMode?: "page" | "sheet";
  initialSection?: string;
}) {
  const { t } = useTranslation();
  const { preferences, updatePreference } = useLocalPreferences();

  useEffect(() => {
    const section =
      initialSection ??
      (typeof window === "undefined"
        ? ""
        : decodeURIComponent(window.location.hash.slice(1)));
    if (!section) return;

    const animationFrame = requestAnimationFrame(() => {
      document.getElementById(section)?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });
    });

    return () => cancelAnimationFrame(animationFrame);
  }, [initialSection]);

  return (
    <main className="mx-auto w-full max-w-4xl min-w-0 space-y-8 overflow-auto p-6">
      <h1 className="text-2xl font-semibold">
        {t("workspace.navigation.preferences")}
      </h1>
      <SettingRow title={t("settingsPage.preferences.appearance.zoom")}>
        <Select
          value={String(preferences.zoomFactor)}
          onValueChange={value => updatePreference("zoomFactor", Number(value))}
        >
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[
              0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7,
              1.8, 1.9, 2,
            ].map(value => (
              <SelectItem key={value} value={String(value)}>
                {Math.round(value * 100)}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
      <AppearanceSettings />
      <DashboardSettings />
      <EditorSettings />
      <FeedbackTab />
    </main>
  );
}
