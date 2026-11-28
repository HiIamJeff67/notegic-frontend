import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@packages/components/shadcn/context-menu";
import {
  HoverCardContent,
  HoverCardTrigger,
} from "@packages/components/shadcn/hover-card";
import { SidebarMenuButton } from "@packages/components/shadcn/sidebar";
import { tError } from "@packages/i18n/error";
import { BlockPackNode } from "@packages/lib/shelf/itemNodes.type";
import { SubShelfNode } from "@packages/lib/shelf/shelfNodes.type";
import toast from "@packages/components/toast/toast";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useCallback } from "react";
import HoverDetailCard from "@/components/commons/HoverDetailCard/HoverDetailCard";
import SidebarHoverCard from "@/components/core/AppUtilitiesWrapper/SidebarHoverCard/SidebarHoverCard";
import { useAppRouter, useMobile, useShelfItem } from "@/hooks";
import { useTranslation } from "@packages/hooks/useTranslation";

interface BlockPackMenuItemProps {
  parent: SubShelfNode;
  current: BlockPackNode;
}

const BlockPackMenuItem = ({ parent, current }: BlockPackMenuItemProps) => {
  const router = useAppRouter();
  const isMobile = useMobile();
  const { i18n, t } = useTranslation();
  const shelfItemManager = useShelfItem();

  const handleBlockPackOnClick = useCallback(() => {
    try {
      router.push(WebURLPathDictionary.app.blockPackEditor._(current.id));
      shelfItemManager.toggleBlockPack(current);
    } catch (error) {
      toast.error(tError(error, t));
    }
  }, [current, router, shelfItemManager]);

  return (
    <ContextMenu>
      <SidebarHoverCard open={isMobile ? false : undefined}>
        <HoverCardTrigger asChild>
          <ContextMenuTrigger asChild>
            <SidebarMenuButton
              className={`w-full rounded-sm whitespace-nowrap text-ellipsis overflow-hidden ${
                shelfItemManager.isFocused(current.id)
                  ? "bg-primary/60"
                  : "bg-transparent"
              }`}
              onClick={handleBlockPackOnClick}
            >
              <span>{current.name}</span>
            </SidebarMenuButton>
          </ContextMenuTrigger>
        </HoverCardTrigger>
        <HoverCardContent
          side="right"
          align="start"
          sideOffset={8}
          className="z-[90] w-72 rounded-sm p-3 text-xs"
        >
          <HoverDetailCard
            title={current.name}
            subtitle={t("workspace.trash.blockPack")}
            id={current.id}
            rows={[
              { field: t("workspace.menu.blocks"), value: current.blockCount },
              {
                field: t("workspace.menu.updated"),
                value: new Date(current.updatedAt).toLocaleDateString(
                  i18n.resolvedLanguage
                ),
              },
            ]}
          />
        </HoverCardContent>
      </SidebarHoverCard>
      <ContextMenuContent>
        <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
        <ContextMenuGroup>
          <ContextMenuItem onClick={handleBlockPackOnClick}>
            <ExternalLink className="mr-2 size-4" />
            {t("workspace.menu.open")}
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuLabel>{t("workspace.menu.edit")}</ContextMenuLabel>
        <ContextMenuGroup>
          <ContextMenuItem
            onClick={() => shelfItemManager.startRenamingItemNode(current)}
          >
            <Pencil className="mr-2 size-4" />
            {t("workspace.menu.rename")}
          </ContextMenuItem>
          <ContextMenuItem
            className="text-destructive focus:text-destructive"
            onClick={async () => {
              try {
                await shelfItemManager.deleteBlockPack(parent, current);
                toast.success(
                  t("workspace.notifications.deleted", { name: current.name })
                );
                if (current.id === (router.params.blockPackId as string)) {
                  router.push(WebURLPathDictionary.app.materialViewer._);
                }
              } catch (error) {
                toast.error(tError(error, t));
              }
            }}
          >
            <Trash2 className="mr-2 size-4" />
            {t("workspace.menu.delete")}
          </ContextMenuItem>
        </ContextMenuGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
};

export default BlockPackMenuItem;
