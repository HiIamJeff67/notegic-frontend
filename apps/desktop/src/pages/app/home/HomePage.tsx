import { useAppCommand } from "@packages/components/hooks/useAppCommand";
import { Button } from "@packages/components/shadcn/button";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { SearchIcon } from "lucide-react";
import { pageTitle } from "@/seo/pageTitle";

export default function HomePage() {
  const { t } = useTranslation();
  const command = useAppCommand();
  usePageTitle(pageTitle(t("workspace.navigation.home")));

  return (
    <main className="flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-canvas p-6">
      <p className="text-center text-sm text-muted-foreground">
        {t("workspace.navigation.homeDescription")}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => command.setOpen(true)}
      >
        <SearchIcon />
        {t("workspace.navigation.search")}
        <kbd className="rounded-sm bg-muted px-1 text-[10px] text-muted-foreground">
          ⌘K
        </kbd>
      </Button>
    </main>
  );
}
