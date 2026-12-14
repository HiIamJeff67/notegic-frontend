import { useShelfItem } from "@/hooks";
import { useBlockEditor } from "@/hooks/useBlockEditor";
import ItemPath from "@/components/paths/ItemPath/ItemPath";
import Participants from "@/components/core/BlockPackEditor/BlockPackParticipantsDropdown";
import { SideMenuController } from "@blocknote/react";
import BlockPackHeader from "@/components/core/BlockPackEditor/BlockPackHeader";
import { Button } from "@packages/components/shadcn/button";
import { Spinner } from "@packages/components/shadcn/spinner";
import { tError } from "@packages/i18n/error";

import BlockSideMenu from "@/components/core/BlockPackEditor/BlockSideMenu";
import { SuggestionMenu } from "@/components/core/BlockPackEditor/SuggestionMenu";

import { useTranslation } from "@packages/hooks/useTranslation";
// @ts-ignore allow side-effect import of BlockNote
import "@blocknote/core/style.css";
import { BlockNoteView } from "@blocknote/shadcn";
import { cn } from "@packages/lib/classname/cn";
import toast from "@packages/components/toast/toast";
import { BlockPackMeta } from "@packages/reducers/blockPackMeta.reducer";
import type { CSSProperties, ReactNode } from "react";
import type { NotegicBlockPackEditor } from "@packages/lib/blockpack";
import { useEffect, useRef, useState } from "react";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { useTheme } from "@packages/hooks/useTheme";
import "@packages/styles/block-editor.css";

export interface BlockPackEditorContentProps {
  blockPackMeta: BlockPackMeta;
  dispatchMeta?: unknown;
}

const BlockPackEditorContent = ({
  blockPackMeta,
}: BlockPackEditorContentProps) => {
  const { editor, state, resync, maximumBlockCount, rejectQuotaExceededEdit } =
    useBlockEditor();
  const shelfItem = useShelfItem();
  const path = (
    <ItemPath
      parentSubShelfId={blockPackMeta.parentId}
      itemId={blockPackMeta.id}
      itemType="BlockPack"
      path={blockPackMeta.path}
      summary={shelfItem.expandedShelves.get(blockPackMeta.rootId)}
    />
  );
  const children = (
    <Participants
      blockPackId={blockPackMeta.id}
      rootShelfId={blockPackMeta.rootId}
      isEditorReady={state === "ready" || state === "readOnly"}
    />
  );
  const { t } = useTranslation();
  const { preferences } = useLocalPreferences();
  const { currentTheme } = useTheme();
  const isRejectingQuotaEdit = useRef(false);
  const [isResyncing, setIsResyncing] = useState(false);
  const editorWidthClass = {
    narrow: "max-w-2xl",
    standard: "max-w-4xl",
    wide: "max-w-7xl",
  }[preferences.editorWidth];
  const shouldShowSideMenu = preferences.blockDragHandle;

  const countBlocks = (blocks: Array<{ children?: unknown }>): number =>
    blocks.reduce(
      (count, block) =>
        count +
        1 +
        (Array.isArray(block.children) ? countBlocks(block.children) : 0),
      0
    );

  const handleEditorChange = () => {
    if (
      isRejectingQuotaEdit.current ||
      maximumBlockCount === null ||
      state !== "ready" ||
      countBlocks(editor.document) <= maximumBlockCount
    ) {
      return;
    }

    isRejectingQuotaEdit.current = true;
    rejectQuotaExceededEdit();
    isRejectingQuotaEdit.current = false;
    toast.error(t("workspace.notifications.realtimeError"));
  };

  useEffect(() => {
    const editorElement = editor.domElement;
    if (!editorElement) return;

    editorElement.spellcheck = preferences.spellcheck;
    editorElement.setAttribute("spellcheck", String(preferences.spellcheck));
  }, [editor, preferences.spellcheck]);

  const handleResync = async () => {
    if (!window.confirm(t("workspace.viewer.resyncConfirm"))) return;

    setIsResyncing(true);
    try {
      await resync();
      toast.success(t("workspace.notifications.reconnecting"));
    } catch (error) {
      toast.error(tError(error, t));
    } finally {
      setIsResyncing(false);
    }
  };

  return (
    <div
      data-slot="document-surface"
      className="flex h-full w-full min-h-0 min-w-0 flex-col bg-background"
    >
      <BlockPackHeader blockPackMeta={blockPackMeta} editor={editor}>
        {children}
      </BlockPackHeader>
      {path}
      <div className="relative isolate h-full w-full overflow-auto rounded-none bg-canvas p-4">
        <div
          className={cn(
            "mx-auto min-h-full w-full",
            editorWidthClass,
            preferences.editorWidth === "wide" && "px-10"
          )}
          style={
            {
              "--notegic-editor-font-size": `${preferences.editorFontSize}px`,
            } as CSSProperties
          }
        >
          {state === "syncError" ? (
            <div className="flex min-h-80 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <p>{t("workspace.viewer.resyncRequired")}</p>
              <Button disabled={isResyncing} onClick={handleResync}>
                {isResyncing && <Spinner />}
                {isResyncing
                  ? t("workspace.viewer.resyncing")
                  : t("workspace.viewer.resyncDocument")}
              </Button>
            </div>
          ) : (
            <BlockNoteView
              editor={editor}
              theme={currentTheme.isDark ? "dark" : "light"}
              editable={state !== "readOnly"}
              onChange={handleEditorChange}
              slashMenu={false}
              sideMenu={false}
              spellCheck={preferences.spellcheck}
              className={cn(
                "notegic-block-editor caret-muted-foreground z-10 [&_.bn-default-styles]:!text-[length:var(--notegic-editor-font-size)] [&_.bn-editor]:!px-4 [&_.bn-editor]:!pb-4 [&_.bn-editor]:!text-[length:var(--notegic-editor-font-size)] [&_.bn-block-content]:py-[3px]",
                shouldShowSideMenu &&
                  "[&_.bn-editor]:!pl-[calc(var(--density-side-menu-size)*2_+_1.5rem)]",
                !preferences.lineWrap &&
                  "[&_.bn-editor]:overflow-x-auto [&_.bn-inline-content]:whitespace-nowrap"
              )}
            >
              <SuggestionMenu editor={editor} />
              {shouldShowSideMenu && (
                <SideMenuController
                  floatingUIOptions={{
                    useFloatingOptions: { placement: "left-start" },
                  }}
                  sideMenu={BlockSideMenu}
                />
              )}
            </BlockNoteView>
          )}
        </div>
      </div>
    </div>
  );
};

export default BlockPackEditorContent;
