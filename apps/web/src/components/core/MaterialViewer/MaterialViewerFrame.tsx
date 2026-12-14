import { MaterialContentType } from "@packages/api/interfaces/enums";
import TruncatedText from "@packages/components/commons/TruncatedText/TruncatedText";
import { Button } from "@packages/components/shadcn/button";
import FunctionBar from "@packages/components/commons/FunctionBar/FunctionBar";
import { Separator } from "@packages/components/shadcn/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { cn } from "@packages/lib/classname/cn";
import toast from "@packages/components/toast/toast";
import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import {
  ChevronDownIcon,
  Copy,
  ExternalLink,
  FilePlus,
  RefreshCw,
} from "lucide-react";
import { useCallback, useState, useTransition } from "react";
import DropFileZone from "@packages/components/commons/DropFileZone/DropFileZone";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { MaterialIcon } from "@packages/components/icons/WorkspaceEntityIcons";
import { useRegisterLoadingDependencies } from "@packages/components/hooks/useLoading";
import { useTranslation } from "@packages/hooks/useTranslation";

export interface MaterialFileState {
  isLoading: boolean;
  isError: boolean;
  onRefresh: () => void;
  onSave: (file: File) => Promise<void>;
  path?: React.ReactNode;
}

interface MaterialViewerFrameProps {
  meta: MaterialMeta;
  file: MaterialFileState;
  materialContentType: MaterialContentType | undefined;
  contentClassName?: string;
  isContentLoading?: boolean;
  editingChildren?: React.ReactNode;
  toolbarChildren?: React.ReactNode;
  fileMenuChildren?: React.ReactNode;
  children: React.ReactNode;
}

const MaterialViewerFrame = ({
  meta,
  file,
  materialContentType,
  contentClassName,
  isContentLoading = false,
  editingChildren,
  toolbarChildren,
  fileMenuChildren,
  children,
}: MaterialViewerFrameProps) => {
  const { i18n, t } = useTranslation();
  const sidebarManager = useSidebar();

  const [isMetaDropdownOpen, setIsMetaDropdownOpen] = useState<boolean>(false);
  const [isImporting, startImportingTransition] = useTransition();
  const contentURL = meta.localContentURL ?? meta.downloadURL;
  const isFileAvailable =
    materialContentType !== MaterialContentType.None && Boolean(contentURL);
  const isFileReady = !file.isLoading && !file.isError && isFileAvailable;
  const isLoading =
    file.isLoading ||
    (!file.isError && isFileAvailable && isContentLoading) ||
    isImporting;
  useRegisterLoadingDependencies(isLoading);

  const copyToClipboard = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        toast.success(t("workspace.notifications.copied"));
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [t]
  );

  const importFile = useCallback(
    async (contentFile: File) => {
      await file.onSave(contentFile);
      toast.success(
        t("workspace.notifications.fileImported", {
          name: contentFile.name,
        })
      );
    },
    [file.onSave, t]
  );

  const handleImportFileOnClick = useCallback(
    async (contentFile: File) => {
      startImportingTransition(async () => {
        try {
          await importFile(contentFile);
        } catch (error) {
          toast.error(tError(error, t));
        }
      });
    },
    [importFile, t]
  );

  return (
    <div
      data-slot="document-surface"
      className="w-full h-full min-w-0 min-h-0 overflow-hidden flex flex-col items-stretch bg-background"
    >
      <LoadingCover condition={isLoading} />
      <FunctionBar
        start={
          <>
            {sidebarManager.isMobile && (
              <SidebarTrigger variant="bar" size="bar" />
            )}
            <DropdownMenu
              open={isMetaDropdownOpen}
              onOpenChange={setIsMetaDropdownOpen}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  variant="bar"
                  size="bar"
                  className="min-w-0 max-w-80 gap-1.5 pr-1.5 pl-2 text-[length:var(--app-toolbar-title-size)] leading-[var(--app-toolbar-title-line-height)] font-semibold text-foreground select-none [&_svg]:size-4"
                >
                  <TruncatedText width="100%">{meta.name}</TruncatedText>
                  <ChevronDownIcon
                    className={`transition ${isMetaDropdownOpen ? "-rotate-180" : ""}`}
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="bottom">
                <DropdownMenuItem
                  onClick={() => copyToClipboard(meta.id.toString())}
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.id")}
                  </span>
                  <TruncatedText
                    width="200px"
                    className="text-muted-foreground"
                  >
                    {meta.id}
                  </TruncatedText>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => copyToClipboard(meta.name)}
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.name")}
                  </span>
                  <TruncatedText
                    width="200px"
                    className="text-muted-foreground"
                  >
                    {meta.name}
                  </TruncatedText>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => copyToClipboard(meta.contentType)}
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.contentType")}
                  </span>
                  <TruncatedText
                    width="200px"
                    className="text-muted-foreground"
                  >
                    {meta.contentType}
                  </TruncatedText>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => copyToClipboard(String(meta.size))}
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.size")}
                  </span>
                  <span className="text-muted-foreground">
                    {t("workspace.viewer.bytes", { count: meta.size })}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    copyToClipboard(
                      meta.updatedAt.toLocaleString(i18n.resolvedLanguage)
                    )
                  }
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.updatedAt")}
                  </span>
                  <span className="text-muted-foreground">
                    {meta.updatedAt.toLocaleString(i18n.resolvedLanguage)}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    copyToClipboard(
                      meta.createdAt.toLocaleString(i18n.resolvedLanguage)
                    )
                  }
                  className="hover:cursor-pointer"
                >
                  <span className="font-semibold">
                    {t("workspace.viewer.createdAt")}
                  </span>
                  <span className="text-muted-foreground">
                    {meta.createdAt.toLocaleString(i18n.resolvedLanguage)}
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {isFileReady && editingChildren ? (
              <>
                <Separator orientation="vertical" className="mx-1 h-4" />
                {editingChildren}
              </>
            ) : null}
          </>
        }
        end={
          <>
            {isFileReady && toolbarChildren ? (
              <>
                {toolbarChildren}
                <Separator orientation="vertical" className="mx-1 h-4" />
              </>
            ) : null}
            <div className="flex shrink-0 items-center">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="bar"
                        size="bar"
                        aria-label={t("workspace.viewer.file")}
                      >
                        <MaterialIcon />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {t("workspace.viewer.file")}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" side="bottom">
                  <DropdownMenuItem
                    disabled={!meta.downloadURL}
                    onClick={async () => {
                      if (!meta.downloadURL) return;
                      await copyToClipboard(meta.downloadURL);
                    }}
                  >
                    <Copy />
                    {t("workspace.viewer.copyUrl")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!meta.downloadURL}
                    onClick={() => {
                      if (!meta.downloadURL) return;
                      window.open(
                        meta.downloadURL,
                        "_blank",
                        "noopener,noreferrer"
                      );
                    }}
                  >
                    <ExternalLink />
                    {t("workspace.viewer.openNewTab")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger
                      disabled={isImporting}
                      className="gap-2 p-1.5"
                    >
                      {isImporting ? (
                        <Spinner />
                      ) : (
                        <>
                          <FilePlus
                            size={18}
                            className="text-muted-foreground"
                          />
                          {t("workspace.viewer.import")}
                        </>
                      )}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropFileZone
                        disabled={isImporting}
                        width="272px"
                        height="calc(var(--density-control-height) * 4)"
                        accept={
                          {
                            [MaterialContentType.JSON]: [".json"],
                            [MaterialContentType.PDF]: [".pdf"],
                            [MaterialContentType.Markdown]: [
                              ".md",
                              ".markdown",
                            ],
                            [MaterialContentType.PlainText]: [".txt"],
                            [MaterialContentType.HTML]: [".html", ".htm"],
                            [MaterialContentType.PNG]: [".png"],
                            [MaterialContentType.JPG]: [".jpg"],
                            [MaterialContentType.JPEG]: [".jpg", ".jpeg"],
                            [MaterialContentType.GIF]: [".gif"],
                            [MaterialContentType.SVG]: [".svg"],
                            [MaterialContentType.WebP]: [".webp"],
                            [MaterialContentType.MP4]: [".mp4"],
                            [MaterialContentType.WebM]: [".webm"],
                            [MaterialContentType.MP3]: [".mp3"],
                          } satisfies Record<
                            Exclude<
                              MaterialContentType,
                              MaterialContentType.None
                            >,
                            string[]
                          >
                        }
                        onDrop={async files => {
                          const targetFile = files[0];
                          if (!targetFile) return;
                          await handleImportFileOnClick(targetFile);
                        }}
                      />
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  {isFileReady && fileMenuChildren}
                </DropdownMenuContent>
              </DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="bar"
                    size="bar"
                    disabled={file.isLoading}
                    onClick={file.onRefresh}
                    aria-label={t("workspace.viewer.refresh")}
                  >
                    <RefreshCw
                      className={file.isLoading ? "animate-spin" : undefined}
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {t("workspace.viewer.refresh")}
                </TooltipContent>
              </Tooltip>
            </div>
          </>
        }
      />
      {file.path}
      <div
        className={cn(
          "relative isolate w-full min-w-0 flex-1 min-h-0 rounded-none bg-canvas",
          contentClassName
        )}
      >
        {!file.isLoading && file.isError && (
          <div
            role="alert"
            className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground"
          >
            <p>{t("workspace.viewer.failedFilePreview")}</p>
          </div>
        )}
        {!file.isLoading && !file.isError && !isFileAvailable && (
          <div className="w-full min-h-[60vh] flex justify-center items-center">
            <div className="font-bold text-foreground text-base text-center">
              {t("workspace.viewer.noFile")}
            </div>
          </div>
        )}
        {isFileReady && children}
      </div>
    </div>
  );
};

export default MaterialViewerFrame;
