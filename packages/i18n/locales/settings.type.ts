import type { EnglishSettingsTranslation } from "@i18n/locales/settings.en";

type TranslationTree<T> = {
  [Key in keyof T]: T[Key] extends string ? string : TranslationTree<T[Key]>;
};

export type SettingsTranslation = TranslationTree<
  typeof EnglishSettingsTranslation
>;
