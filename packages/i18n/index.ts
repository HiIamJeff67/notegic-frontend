import { EnglishCommonTranslation } from "@i18n/locales/common.en";
import { JapaneseCommonTranslation } from "@i18n/locales/common.ja";
import { KoreanCommonTranslation } from "@i18n/locales/common.ko";
import { SimpleChineseCommonTranslation } from "@i18n/locales/common.zh-CN";
import { TraditionalChineseCommonTranslation } from "@i18n/locales/common.zh-TW";
import { EnglishServerTranslation } from "@i18n/locales/server.en";
import { JapaneseServerTranslation } from "@i18n/locales/server.ja";
import { KoreanServerTranslation } from "@i18n/locales/server.ko";
import { SimpleChineseServerTranslation } from "@i18n/locales/server.zh-CN";
import { TraditionalChineseServerTranslation } from "@i18n/locales/server.zh-TW";
import { EnglishSettingsTranslation } from "@i18n/locales/settings.en";
import { JapaneseSettingsTranslation } from "@i18n/locales/settings.ja";
import { KoreanSettingsTranslation } from "@i18n/locales/settings.ko";
import { SimpleChineseSettingsTranslation } from "@i18n/locales/settings.zh-CN";
import { TraditionalChineseSettingsTranslation } from "@i18n/locales/settings.zh-TW";
import { EnglishWorkspaceTranslation } from "@i18n/locales/workspace.en";
import { JapaneseWorkspaceTranslation } from "@i18n/locales/workspace.ja";
import { KoreanWorkspaceTranslation } from "@i18n/locales/workspace.ko";
import { SimpleChineseWorkspaceTranslation } from "@i18n/locales/workspace.zh-CN";
import { TraditionalChineseWorkspaceTranslation } from "@i18n/locales/workspace.zh-TW";

export type { SupportedLanguage } from "@i18n/language";
export { isSupportedLanguage, supportedLanguages } from "@i18n/language";

export const resources = {
  en: {
    translation: {
      ...EnglishCommonTranslation,
      ...EnglishSettingsTranslation,
      server: EnglishServerTranslation,
      workspace: EnglishWorkspaceTranslation,
    },
  },
  "zh-TW": {
    translation: {
      ...TraditionalChineseCommonTranslation,
      ...TraditionalChineseSettingsTranslation,
      server: TraditionalChineseServerTranslation,
      workspace: TraditionalChineseWorkspaceTranslation,
    },
  },
  "zh-CN": {
    translation: {
      ...SimpleChineseCommonTranslation,
      ...SimpleChineseSettingsTranslation,
      server: SimpleChineseServerTranslation,
      workspace: SimpleChineseWorkspaceTranslation,
    },
  },
  ja: {
    translation: {
      ...JapaneseCommonTranslation,
      ...JapaneseSettingsTranslation,
      server: JapaneseServerTranslation,
      workspace: JapaneseWorkspaceTranslation,
    },
  },
  ko: {
    translation: {
      ...KoreanCommonTranslation,
      ...KoreanSettingsTranslation,
      server: KoreanServerTranslation,
      workspace: KoreanWorkspaceTranslation,
    },
  },
} as const;
