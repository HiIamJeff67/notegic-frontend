import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { Slider } from "@packages/components/shadcn/slider";
import { useTheme } from "@packages/hooks/useTheme";
import { useTranslation } from "@packages/hooks/useTranslation";
import { AllLanguageData } from "@packages/i18n/availableLanguages";
import { useLocalPreferences } from "@/hooks/useLocalPreferences";
import type {
  Density,
  EditorWidth,
} from "@/providers/LocalPreferencesProvider";
import {
  MaxSidebarHoverDelay,
  SidebarHoverDelayStep,
} from "@/providers/LocalPreferencesProvider";
import {
  Section,
  SettingRow,
  SwitchRow,
} from "@/pages/app/setting/preferences/tabs/PreferenceRows";

type PreferenceSettingsLayout = "panel" | "article";

const AppearanceSettings = ({
  layout = "panel",
}: {
  layout?: PreferenceSettingsLayout;
}) => {
  const { preferences, updatePreference } = useLocalPreferences();
  const { i18n, t } = useTranslation();
  const themeManager = useTheme();

  return (
    <Section id="appearance" article={layout === "article"}>
      <SettingRow
        title={t("settingsPage.preferences.appearance.theme")}
        description={t("settingsPage.preferences.appearance.themeDescription")}
      >
        <Select
          value={themeManager.currentTheme.id}
          onValueChange={value => void themeManager.switchCurrentTheme(value)}
        >
          <SelectTrigger className="w-48">
            <SelectValue
              placeholder={t("settingsPage.preferences.appearance.chooseTheme")}
            />
          </SelectTrigger>
          <SelectContent>
            {themeManager.availableThemes.map(theme => (
              <SelectItem key={theme.id} value={theme.id}>
                {t(theme.translationKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow
        title={t("settingsPage.preferences.appearance.language")}
        description={t(
          "settingsPage.preferences.appearance.languageDescription"
        )}
      >
        <Select
          value={i18n.resolvedLanguage}
          onValueChange={value => void i18n.changeLanguage(value)}
        >
          <SelectTrigger className="w-48">
            <SelectValue
              placeholder={t(
                "settingsPage.preferences.appearance.chooseLanguage"
              )}
            />
          </SelectTrigger>
          <SelectContent>
            {AllLanguageData.map(language => (
              <SelectItem key={language.code} value={language.code}>
                {language.nativeName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow
        title={t("settingsPage.preferences.appearance.density")}
        description={t(
          "settingsPage.preferences.appearance.densityDescription"
        )}
      >
        <div className="flex rounded-md border border-border bg-muted p-1">
          {[
            [
              "comfortable",
              t("settingsPage.preferences.appearance.comfortable"),
            ],
            ["balanced", t("settingsPage.preferences.appearance.balanced")],
            ["compact", t("settingsPage.preferences.appearance.compact")],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => updatePreference("density", value as Density)}
              className={`h-8 rounded-sm px-3 text-sm transition ${
                preferences.density === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-card hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </SettingRow>

      <SwitchRow
        title={t("settingsPage.preferences.appearance.reduceMotion")}
        description={t(
          "settingsPage.preferences.appearance.reduceMotionDescription"
        )}
        checked={preferences.reduceMotion}
        onCheckedChange={checked => updatePreference("reduceMotion", checked)}
      />
      <SwitchRow
        title={t("settingsPage.preferences.appearance.tactileFeedback")}
        description={t(
          "settingsPage.preferences.appearance.tactileFeedbackDescription"
        )}
        checked={preferences.tactileFeedback}
        onCheckedChange={checked =>
          updatePreference("tactileFeedback", checked)
        }
      />
      <SettingRow
        title={t("settingsPage.preferences.appearance.sidebarHoverDelay")}
        description={t(
          "settingsPage.preferences.appearance.sidebarHoverDelayDescription"
        )}
        hideSeparator
      >
        <div className="flex w-52 shrink-0 items-center gap-3">
          <Slider
            aria-label={t(
              "settingsPage.preferences.appearance.sidebarHoverDelay"
            )}
            aria-valuetext={
              preferences.sidebarHoverDelay === MaxSidebarHoverDelay
                ? t("settingsPage.preferences.appearance.sidebarHoverDisabled")
                : t("settingsPage.preferences.appearance.sidebarHoverSeconds", {
                    seconds: preferences.sidebarHoverDelay / 1000,
                  })
            }
            value={[preferences.sidebarHoverDelay]}
            min={0}
            max={MaxSidebarHoverDelay}
            step={SidebarHoverDelayStep}
            onValueChange={value =>
              updatePreference("sidebarHoverDelay", value[0] ?? 250)
            }
          />
          <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums">
            {preferences.sidebarHoverDelay === MaxSidebarHoverDelay
              ? t("settingsPage.preferences.appearance.sidebarHoverDisabled")
              : t("settingsPage.preferences.appearance.sidebarHoverSeconds", {
                  seconds: preferences.sidebarHoverDelay / 1000,
                })}
          </span>
        </div>
      </SettingRow>
    </Section>
  );
};

const EditorSettings = ({
  layout = "panel",
}: {
  layout?: PreferenceSettingsLayout;
}) => {
  const { preferences, updatePreference } = useLocalPreferences();
  const { t } = useTranslation();

  return (
    <Section id="editor" article={layout === "article"}>
      <SettingRow
        title={t("settingsPage.preferences.editor.pageWidth")}
        description={t("settingsPage.preferences.editor.pageWidthDescription")}
      >
        <Select
          value={preferences.editorWidth}
          onValueChange={value =>
            updatePreference("editorWidth", value as EditorWidth)
          }
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="narrow">
              {t("settingsPage.preferences.editor.narrow")}
            </SelectItem>
            <SelectItem value="standard">
              {t("settingsPage.preferences.editor.standard")}
            </SelectItem>
            <SelectItem value="wide">
              {t("settingsPage.preferences.editor.wide")}
            </SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow
        title={t("settingsPage.preferences.editor.textSize")}
        description={t("settingsPage.preferences.editor.textSizeDescription")}
      >
        <div className="flex w-52 shrink-0 items-center gap-3">
          <Slider
            value={[preferences.editorFontSize]}
            min={13}
            max={20}
            step={1}
            onValueChange={value =>
              updatePreference("editorFontSize", value[0] ?? 15)
            }
          />
          <span className="w-10 text-right text-sm font-semibold">
            {preferences.editorFontSize}px
          </span>
        </div>
      </SettingRow>

      <SwitchRow
        title={t("settingsPage.preferences.editor.lineWrap")}
        description={t("settingsPage.preferences.editor.lineWrapDescription")}
        checked={preferences.lineWrap}
        onCheckedChange={checked => updatePreference("lineWrap", checked)}
      />
      <SwitchRow
        title={t("settingsPage.preferences.editor.spellcheck")}
        description={t("settingsPage.preferences.editor.spellcheckDescription")}
        checked={preferences.spellcheck}
        onCheckedChange={checked => updatePreference("spellcheck", checked)}
      />
      <SwitchRow
        title={t("settingsPage.preferences.editor.dragHandle")}
        description={t("settingsPage.preferences.editor.dragHandleDescription")}
        checked={preferences.blockDragHandle}
        onCheckedChange={checked =>
          updatePreference("blockDragHandle", checked)
        }
        hideSeparator
      />
    </Section>
  );
};

const MinDashboardWidthFrameCount = 4;
const MaxDashboardWidthFrameCount = 16;
const DashboardWidthFrameCountStep = 2;

const DashboardSettings = ({
  layout = "panel",
}: {
  layout?: PreferenceSettingsLayout;
}) => {
  const { preferences, updatePreference } = useLocalPreferences();
  const { t } = useTranslation();

  return (
    <Section id="dashboard" article={layout === "article"}>
      <SwitchRow
        title={t("settingsPage.preferences.dashboard.manualWidth")}
        description={t(
          "settingsPage.preferences.dashboard.manualWidthDescription"
        )}
        checked={preferences.manualDashboardWidth}
        onCheckedChange={checked =>
          updatePreference("manualDashboardWidth", checked)
        }
        hideSeparator={!preferences.manualDashboardWidth}
      />
      {preferences.manualDashboardWidth && (
        <div
          className={
            layout === "panel"
              ? "border-b border-border/50 pb-[calc(var(--density-content-padding)*0.75)]"
              : "pb-[calc(var(--density-content-padding)*0.75)]"
          }
        >
          <div className="rounded-lg bg-muted/50 p-4">
            <div className="flex items-center gap-3">
              <Slider
                value={[preferences.dashboardWidthFrameCount]}
                min={MinDashboardWidthFrameCount}
                max={MaxDashboardWidthFrameCount}
                step={DashboardWidthFrameCountStep}
                onValueChange={value =>
                  updatePreference(
                    "dashboardWidthFrameCount",
                    value[0] ?? MinDashboardWidthFrameCount
                  )
                }
              />
              <span className="w-10 text-right text-sm font-semibold">
                {preferences.dashboardWidthFrameCount}
              </span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {t("settingsPage.preferences.dashboard.widthDescription")}
            </p>
          </div>
        </div>
      )}
    </Section>
  );
};

export { AppearanceSettings, DashboardSettings, EditorSettings };
