import { Button } from "@packages/components/shadcn/button";
import { Input } from "@packages/components/shadcn/input";
import {
  SidebarTrigger,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import { tError } from "@packages/i18n/error";
import toast from "@packages/components/toast/toast";
import { Link } from "@tanstack/react-router";
import { BookOpenIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { useLoading, useShelfItem } from "@/hooks";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { pageTitle } from "@/seo/pageTitle";

const BlockPackEditorIndexPage = () => {
  usePageTitle(pageTitle("Block Packs"));

  const loadingManager = useLoading();
  const { t } = useTranslation();
  const shelfItemManager = useShelfItem();
  const sidebarManager = useSidebar();

  const [newShelfName, setNewShelfName] = useState<string>("");

  const handleCreateRootShelfOnSubmit = useCallback(async (): Promise<void> => {
    await loadingManager.startAsyncTransactionLoading(async () => {
      try {
        if (newShelfName.replaceAll(" ", "") === "") {
          throw new Error("workspace.pages.newShelfNameEmpty");
        }

        await shelfItemManager.createRootShelf(newShelfName);
      } catch (error) {
        toast.error(tError(error, t));
      } finally {
        setNewShelfName("");
      }
    });
  }, [newShelfName, loadingManager, t, shelfItemManager]);

  return (
    <div
      className={
        sidebarManager.isMobile
          ? "flex h-full w-full flex-col items-center justify-center gap-4 pt-10"
          : "flex h-full w-full flex-col items-center justify-center gap-4"
      }
    >
      {sidebarManager.isMobile && (
        <SidebarTrigger className="fixed top-2 left-2 z-40 border-none bg-transparent" />
      )}
      <div className="w-full text-center font-bold text-4xl mb-2 px-2">
        {t("workspace.pages.newBlockPackSpace")}
      </div>
      <Input
        placeholder={t("workspace.navigation.shelfNamePlaceholder")}
        value={newShelfName}
        onChange={e => setNewShelfName(e.target.value)}
        className="w-2/3"
      />
      <div className="flex justify-center items-center gap-16">
        <Button
          variant="default"
          type="submit"
          onClick={handleCreateRootShelfOnSubmit}
        >
          {t("common.confirm")}
        </Button>
        <Button variant="secondary" asChild>
          <Link to="/document" hash="block-packs">
            <BookOpenIcon />
            <span>{t("workspace.navigation.seeDocument")}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
};

export default BlockPackEditorIndexPage;
