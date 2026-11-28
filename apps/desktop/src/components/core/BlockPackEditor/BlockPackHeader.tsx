import type { BlockNoteEditor } from "@blocknote/core";
import type { PartialBlock } from "@blocknote/core";
import TruncatedText from "@packages/components/commons/TruncatedText/TruncatedText";
import { Button } from "@packages/components/shadcn/button";
import { ButtonGroup } from "@packages/components/shadcn/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/components/shadcn/dropdown-menu";
import {
  SidebarTrigger,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import { Spinner } from "@packages/components/shadcn/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import { tError } from "@packages/i18n/error";
import {
  convertBlocksToDOCX,
  convertBlocksToHTML,
  convertBlocksToJSON,
  convertBlocksToMarkdown,
  convertBlocksToPDF,
  convertBlocksToPlainText,
  FileContentType,
} from "@packages/lib/blockpack/conversions";
import DropFileZone from "@packages/components/commons/DropFileZone/DropFileZone";
import { useTranslation } from "@packages/hooks/useTranslation";
import toast from "@packages/components/toast/toast";
import type { BlockPackMeta } from "@packages/reducers/blockPackMeta.reducer";
import { ChevronDownIcon, Download, Import } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";

interface BlockPackHeaderProps {
  blockPackMeta: Pick<BlockPackMeta, "id" | "name" | "blockCount"> &
    Partial<Pick<BlockPackMeta, "updatedAt" | "createdAt">>;
  editor: BlockNoteEditor<any, any, any>;
  children?: ReactNode;
}

const BlockPackHeader = ({
  blockPackMeta,
  editor,
  children,
}: BlockPackHeaderProps) => {
  const { i18n, t } = useTranslation();
  const sidebarManager = useSidebar();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isImporting, startImportingTransition] = useTransition();
  const [isExporting, startExportingTransition] = useTransition();

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("workspace.notifications.copied"));
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  const handleImportFiles = async (files: File[]) => {
    if (!files.length) return;

    startImportingTransition(async () => {
      try {
        const file = files[0];
        let blocks: PartialBlock<any, any, any>[] | undefined = undefined;

        switch (file.type) {
          case FileContentType.Markdown:
          case FileContentType.PlainText: // use the same way as markdown to parse the text
            const markdownText = await file.text();
            blocks = await editor.tryParseMarkdownToBlocks(markdownText);
            break;
          case FileContentType.HTML:
            const htmlText = await file.text();
            blocks = await editor.tryParseHTMLToBlocks(htmlText);
            break;
          case FileContentType.JSON:
            const jsonText = await file.text();
            blocks = JSON.parse(jsonText) as PartialBlock<any, any, any>[];
            break;
          default:
            throw new Error(`Unexpected content type received`);
        }

        if (!blocks) {
          throw new Error(`Unexpected content type received`);
        }

        editor.replaceBlocks([editor.document[0]?.id], blocks);

        toast.success(
          t("workspace.notifications.fileImported", { name: file.name })
        );
      } catch (error) {
        toast.error(tError(error, t));
      }
    });
  };

  const handleExportFiles = async (contentType: FileContentType) => {
    startExportingTransition(async () => {
      try {
        let blob: Blob | undefined = undefined;
        const a = document.createElement("a");

        switch (contentType) {
          case FileContentType.Markdown:
            blob = await convertBlocksToMarkdown(editor);
            a.download = `${blockPackMeta.name}.md`;
            break;
          case FileContentType.HTML:
            blob = await convertBlocksToHTML(editor);
            a.download = `${blockPackMeta.name}.html`;
            break;
          case FileContentType.PlainText:
            blob = await convertBlocksToPlainText(editor);
            a.download = `${blockPackMeta.name}.txt`;
            break;
          case FileContentType.JSON:
            blob = await convertBlocksToJSON(editor);
            a.download = `${blockPackMeta.name}.json`;
            break;
          case FileContentType.PDF:
            blob = await convertBlocksToPDF(editor);
            a.download = `${blockPackMeta.name}.pdf`;
            break;
          case FileContentType.DOCX:
            blob = await convertBlocksToDOCX(editor);
            a.download = `${blockPackMeta.name}.docx`;
            break;
          default:
            throw new Error(`Unexpected content type received`);
        }

        if (!blob) {
          throw new Error(`Unexpected content type received`);
        }

        const url = URL.createObjectURL(blob);
        a.href = url;
        a.click();
        URL.revokeObjectURL(url);

        toast.success(t("workspace.notifications.exported"));
      } catch (error) {
        toast.error(tError(error, t));
      }
    });
  };

  return (
    <header className="flex h-[var(--app-toolbar-height)] w-full shrink-0 items-center justify-between gap-3 border-b border-border/40 bg-inset/75 px-3 py-1.5 backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {sidebarManager.isMobile && <SidebarTrigger />}
        <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="h-9 min-w-0 max-w-full gap-2 border-none px-2 text-[length:var(--app-toolbar-title-size)] leading-[var(--app-toolbar-title-line-height)] font-semibold select-none focus-visible:ring-0 focus-visible:ring-offset-0"
            >
              <TruncatedText width="240px" className="min-w-0 max-w-full">
                {blockPackMeta.name}
              </TruncatedText>
              <ChevronDownIcon
                className={`transition ${isDropdownOpen ? "-rotate-180" : ""}`}
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="bottom">
            <DropdownMenuItem
              onClick={() => {
                if (blockPackMeta.id)
                  copyToClipboard(blockPackMeta.id.toString());
              }}
              className="hover:cursor-pointer"
            >
              <span className="font-semibold">{t("workspace.viewer.id")}</span>
              <TruncatedText width="200px" className="text-muted-foreground">
                {blockPackMeta.id}
              </TruncatedText>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => copyToClipboard(blockPackMeta.name)}
              className="hover:cursor-pointer"
            >
              <span className="font-semibold">
                {t("workspace.viewer.name")}
              </span>
              <TruncatedText width="200px" className="text-muted-foreground">
                {blockPackMeta.name}
              </TruncatedText>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                copyToClipboard(blockPackMeta.blockCount.toString())
              }
              className="hover:cursor-pointer"
            >
              <span className="font-semibold">
                {t("workspace.viewer.blockCount")}
              </span>
              <TruncatedText width="200px" className="text-muted-foreground">
                {blockPackMeta.blockCount}
              </TruncatedText>
            </DropdownMenuItem>
            {blockPackMeta.updatedAt && (
              <DropdownMenuItem
                onClick={() => {
                  if (blockPackMeta.updatedAt)
                    copyToClipboard(
                      blockPackMeta.updatedAt.toLocaleString(
                        i18n.resolvedLanguage
                      )
                    );
                }}
                className="hover:cursor-pointer"
              >
                <span className="font-semibold">
                  {t("workspace.viewer.updatedAt")}
                </span>
                <span className="text-muted-foreground">
                  {blockPackMeta.updatedAt.toLocaleString(
                    i18n.resolvedLanguage
                  )}
                </span>
              </DropdownMenuItem>
            )}
            {blockPackMeta.createdAt && (
              <DropdownMenuItem
                onClick={() => {
                  if (blockPackMeta.createdAt)
                    copyToClipboard(
                      blockPackMeta.createdAt.toLocaleString(
                        i18n.resolvedLanguage
                      )
                    );
                }}
                className="hover:cursor-pointer"
              >
                <span className="font-semibold">
                  {t("workspace.viewer.createdAt")}
                </span>
                <span className="text-muted-foreground">
                  {blockPackMeta.createdAt.toLocaleString(
                    i18n.resolvedLanguage
                  )}
                </span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        <ButtonGroup className="shrink-0">
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 px-0 [&_svg]:size-3.5"
                    aria-label={t("workspace.viewer.import")}
                  >
                    {isImporting ? <Spinner /> : <Import />}
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.viewer.import")}
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" side="bottom">
              <DropFileZone
                disabled={!editor}
                width="300px"
                height="200px"
                onDrop={handleImportFiles}
              >
                <p className="text-sm text-muted-foreground">
                  {t("workspace.viewer.dropFiles")}
                </p>
              </DropFileZone>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 px-0 [&_svg]:size-3.5"
                    aria-label={t("workspace.viewer.export")}
                  >
                    {isExporting ? <Spinner /> : <Download />}
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.viewer.export")}
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" side="bottom">
              <DropdownMenuItem
                onClick={async () => {
                  await handleExportFiles(FileContentType.Markdown);
                }}
              >
                <span className="font-semibold">
                  {t("workspace.viewer.markdown")}
                </span>
                <span className="text-muted-foreground">(.md)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () =>
                  await handleExportFiles(FileContentType.HTML)
                }
              >
                <span className="font-semibold">
                  {t("workspace.viewer.html")}
                </span>
                <span className="text-muted-foreground">(.html)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () =>
                  await handleExportFiles(FileContentType.PlainText)
                }
              >
                <span className="font-semibold">
                  {t("workspace.viewer.plainText")}
                </span>
                <span className="text-muted-foreground">(.txt)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () =>
                  await handleExportFiles(FileContentType.JSON)
                }
              >
                <span className="font-semibold">
                  {t("workspace.viewer.rawJson")}
                </span>
                <span className="text-muted-foreground">(.json)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () =>
                  await handleExportFiles(FileContentType.PDF)
                }
              >
                <span className="font-semibold">
                  {t("workspace.viewer.pdf")}
                </span>
                <span className="text-muted-foreground">(.pdf)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () =>
                  await handleExportFiles(FileContentType.DOCX)
                }
              >
                <span className="font-semibold">
                  {t("workspace.viewer.word")}
                </span>
                <span className="text-muted-foreground">(.docx)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </ButtonGroup>
      </div>
    </header>
  );
};

export default BlockPackHeader;
