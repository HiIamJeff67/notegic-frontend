import { AllLanguageData } from "@packages/i18n/availableLanguages";
import { useTranslation } from "@packages/hooks/useTranslation";
import { HomeMenuSection } from "@/components/menus/HomeMenu/HomeMenuSection";
import { SelectionDot } from "@/components/menus/HomeMenu/SelectionDot";

export const LanguageMenu = () => {
  const { i18n, t } = useTranslation();

  return (
    <HomeMenuSection label={t("languages.language")}>
      <div>
        {AllLanguageData.map((language, index) => (
          <div className="relative" key={language.code}>
            <button
              className="relative z-10 flex min-w-0 w-full cursor-pointer items-start gap-3 py-1.5 text-left text-sm font-medium text-foreground transition-colors hover:text-foreground"
              onClick={() => void i18n.changeLanguage(language.code)}
              type="button"
            >
              <SelectionDot
                selected={i18n.resolvedLanguage === language.code}
              />
              <span className="min-w-0 break-words">{language.nativeName}</span>
            </button>
            {index < AllLanguageData.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute left-[5px] top-3 -bottom-3 w-px bg-foreground/35"
              />
            )}
          </div>
        ))}
      </div>
    </HomeMenuSection>
  );
};
