import { Button } from "@packages/components/shadcn/button";
import {
  SidebarTrigger,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import { cn } from "@packages/lib/classname/cn";
import {
  LocalStorage,
  LocalStorageKey,
} from "@packages/lib/storage/localStorage";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import {
  HeartIcon,
  IdCardIcon,
  Maximize2Icon,
  PanelRightOpenIcon,
  UserRoundIcon,
} from "lucide-react";
import { useEffect } from "react";
import {
  Article,
  ArticleContent,
  ArticleNavigationBar,
  type ArticleNavigationItem,
  ArticleParagraph,
  ArticleParagraphContent,
  ArticleParagraphHeader,
  ArticleParagraphSeparator,
} from "@/components/commons/Article/Article";
import { useAppRouter } from "@/hooks/useAppRouter";
import { useNetwork } from "@packages/hooks/useNetwork";
import { useScreen } from "@packages/hooks/useScreen";
import { useSettingsDisplay } from "@/hooks/useSettingDisplay";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { pageTitle } from "@/seo/pageTitle";
import AccountTab from "@/pages/app/setting/account/tabs/AccountTab";
import ProfileTab from "@/pages/app/setting/account/tabs/ProfileTab";
import UpgradeTab from "@/pages/app/setting/account/tabs/UpgradeTab";

const AccountSettingsPage = ({
  displayMode = "page",
  previewMode = false,
  initialSection,
}: {
  displayMode?: "page" | "sheet";
  previewMode?: boolean;
  initialSection?: string;
}) => {
  usePageTitle(displayMode === "page" ? pageTitle("Account") : null);

  const router = useAppRouter();
  const { t } = useTranslation();
  const { isOnline } = useNetwork();
  const offlineHint = isOnline
    ? undefined
    : t("workspace.pages.accountOffline");
  const { width: screenWidth } = useScreen();
  const sidebarManager = useSidebar();
  const { openSheet, closeSheet } = useSettingsDisplay();
  const navigationItems = [
    {
      id: "personal",
      title: t("settingsPage.account.personal.title"),
      description: t("settingsPage.account.personal.description"),
      weight: 5,
      icon: UserRoundIcon,
    },
    {
      id: "account",
      title: t("settingsPage.account.account.title"),
      description: t("settingsPage.account.account.description"),
      weight: 3,
      icon: IdCardIcon,
    },
    {
      id: "upgrade",
      title: t("settingsPage.account.upgrade.title"),
      description: t("settingsPage.account.upgrade.description"),
      weight: 4,
      icon: HeartIcon,
    },
  ] satisfies ArticleNavigationItem[];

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
    <div
      className={cn(
        "relative h-full min-h-0 [&_.flex.flex-col.gap-5]:gap-[var(--density-content-gap)] [&_.flex.flex-col.gap-6]:gap-[var(--density-content-gap)]",
        sidebarManager.isMobile && "pt-10",
        displayMode === "sheet" ? "bg-sidebar" : "bg-canvas"
      )}
    >
      {sidebarManager.isMobile && (
        <SidebarTrigger className="fixed top-2 right-2 z-40" />
      )}
      {screenWidth >= 1024 && (
        <Button
          data-density-static
          type="button"
          variant="default"
          size="icon"
          className="absolute top-0 left-0 z-20 m-2 size-7 p-0 select-none bg-transparent text-foreground hover:bg-primary"
          aria-label={
            displayMode === "sheet"
              ? t("settingsPage.openAsPage")
              : t("settingsPage.openInSheet")
          }
          title={
            displayMode === "sheet"
              ? t("settingsPage.openAsPage")
              : t("settingsPage.openInSheet")
          }
          onClick={() => {
            LocalStorage.setItem(
              LocalStorageKey.settingsDisplayMode,
              displayMode === "sheet" ? "page" : "sheet"
            );

            if (displayMode === "sheet") {
              closeSheet();
              router.push(WebURLPathDictionary.app.setting.account);

              return;
            }

            openSheet("account");
            router.push(WebURLPathDictionary.app.dashboard._);
          }}
        >
          {displayMode === "sheet" ? <Maximize2Icon /> : <PanelRightOpenIcon />}
        </Button>
      )}
      <Article className="gap-0 overflow-x-hidden lg:gap-0">
        <ArticleNavigationBar
          items={navigationItems}
          className={
            displayMode === "sheet" ? "hidden lg:block lg:w-8" : "lg:w-8"
          }
        />
        <ArticleContent className="m-0 flex flex-col gap-0 !pb-[var(--density-content-padding)]">
          <ArticleParagraph id="personal">
            <ArticleParagraphHeader>
              <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground">
                {t("settingsPage.account.eyebrow")}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <UserRoundIcon className="size-7 shrink-0" />
                <h1 className="text-3xl font-semibold tracking-tight">
                  {t("settingsPage.account.personal.title")}
                </h1>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("settingsPage.account.personal.description")}
              </p>
            </ArticleParagraphHeader>
            <ArticleParagraphContent className="max-w-none space-y-0 text-foreground">
              <fieldset
                disabled={!isOnline}
                title={offlineHint}
                className="min-w-0"
              >
                <ProfileTab layout="page" />
              </fieldset>
            </ArticleParagraphContent>
          </ArticleParagraph>

          <ArticleParagraphSeparator fullWidth />

          <ArticleParagraph id="account">
            <ArticleParagraphHeader>
              <div className="flex items-center gap-3">
                <IdCardIcon className="size-6 shrink-0" />
                <h2 className="text-2xl font-semibold tracking-tight">
                  {t("settingsPage.account.account.title")}
                </h2>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("settingsPage.account.account.description")}
              </p>
            </ArticleParagraphHeader>
            <ArticleParagraphContent className="max-w-none space-y-0 text-foreground">
              <fieldset
                disabled={!isOnline}
                title={offlineHint}
                className="min-w-0"
              >
                <AccountTab layout="page" />
              </fieldset>
            </ArticleParagraphContent>
          </ArticleParagraph>

          <ArticleParagraphSeparator fullWidth />

          <ArticleParagraph id="upgrade">
            <ArticleParagraphHeader>
              <div className="flex items-center gap-3">
                <HeartIcon className="size-6 shrink-0" />
                <h2 className="text-2xl font-semibold tracking-tight">
                  {t("settingsPage.account.upgrade.title")}
                </h2>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("settingsPage.account.upgrade.description")}
              </p>
            </ArticleParagraphHeader>
            <ArticleParagraphContent className="max-w-none space-y-0 text-foreground">
              <UpgradeTab layout="page" />
            </ArticleParagraphContent>
          </ArticleParagraph>

          <ArticleParagraphSeparator fullWidth />
        </ArticleContent>
      </Article>
    </div>
  );
};

export default AccountSettingsPage;
