import { NotegicAPIError } from "@packages/api/exceptions";
import { MaterialContentType } from "@packages/api/interfaces/enums";
import { Button } from "@packages/components/shadcn/button";
import { ButtonGroup } from "@packages/components/shadcn/button-group";
import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@packages/components/shadcn/dropdown-menu";
import { Input } from "@packages/components/shadcn/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@packages/components/shadcn/popover";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@packages/components/shadcn/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  EraserIcon,
  HighlighterIcon,
  MinusIcon,
  MousePointer,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  TypeIcon,
  XIcon,
} from "lucide-react";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorkerURL from "pdfjs-dist/legacy/build/pdf.worker.mjs?url";
import {
  type FormEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { request as requestRemote } from "@/api/functions/helpers/request";
import MaterialViewerFrame, {
  type MaterialFileState,
} from "@/components/core/MaterialViewer/MaterialViewerFrame";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerURL;

interface MaterialPDFViewerContentProps {
  meta: MaterialMeta;
  file: MaterialFileState;
}

interface Annotation {
  id: string;
  type: "highlight" | "text" | "drawing" | "cursor";
  page: number;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  points?: { x: number; y: number }[];
}

type AnnotationTool = Annotation["type"];

type PDFPreviewFailureStage =
  | "document"
  | "data"
  | "page"
  | "canvas"
  | "render";

interface PDFPreviewFailure {
  stage: PDFPreviewFailureStage;
  name: string;
  status?: number;
}

const MaterialPDFViewerContent = ({
  meta,
  file,
}: MaterialPDFViewerContentProps) => {
  const { t } = useTranslation();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isContentHoveredRef = useRef(false);
  const renderTaskRef = useRef<ReturnType<pdfjs.PDFPageProxy["render"]> | null>(
    null
  );
  const renderVersionRef = useRef<number>(0);
  const drawingPointsRef = useRef<{ x: number; y: number }[]>([]);
  const isDrawingRef = useRef<boolean>(false);

  const [pdfDocument, setPdfDocument] = useState<pdfjs.PDFDocumentProxy | null>(
    null
  );
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [currentTool, setCurrentTool] = useState<AnnotationTool>("cursor");
  const [scale, setScale] = useState<number>(1.5);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [previewFailure, setPreviewFailure] =
    useState<PDFPreviewFailure | null>(null);
  const [renderedURL, setRenderedURL] = useState<string | null>(null);
  const [textAnnotationPopover, setTextAnnotationPopover] = useState<{
    page: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const [textAnnotationDraft, setTextAnnotationDraft] = useState<string>("");
  const [isApplyingAnnotations, setIsApplyingAnnotations] =
    useState<boolean>(false);
  const contentURL = meta.localContentURL ?? meta.downloadURL;

  const reportPreviewFailure = (
    stage: PDFPreviewFailureStage,
    error: unknown
  ) => {
    const name =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    const status =
      error instanceof NotegicAPIError
        ? error.unWrap.status
        : typeof error === "object" &&
            error !== null &&
            "status" in error &&
            typeof error.status === "number" &&
            Number.isInteger(error.status)
          ? error.status
          : undefined;
    const failure = {
      stage,
      name,
      ...(status === undefined ? {} : { status }),
    };

    setPreviewFailure(failure);
    setIsAvailable(false);
    console.error(
      `[PDF preview] ${stage} failed with ${name}${status === undefined ? "" : ` (HTTP ${status})`}`
    );
  };

  const renderAnnotations = (
    context: CanvasRenderingContext2D,
    pageNumber: number
  ) => {
    context.save();

    annotations
      .filter(annotation => annotation.page === pageNumber)
      .forEach(annotation => {
        switch (annotation.type) {
          case "highlight":
            context.fillStyle = "rgba(255, 230, 0, 0.35)";
            context.fillRect(
              annotation.x * scale,
              annotation.y * scale,
              (annotation.width ?? 120) * scale,
              (annotation.height ?? 24) * scale
            );
            break;

          case "text":
            context.fillStyle = "#111827";
            context.font = `${16 * scale}px Arial`;
            context.fillText(
              annotation.text ?? "",
              annotation.x * scale,
              annotation.y * scale
            );
            break;

          case "drawing":
            if (!annotation.points || annotation.points.length < 2) break;
            const [firstPoint, ...nextPoints] = annotation.points;
            if (!firstPoint) break;

            context.strokeStyle = "#ef4444";
            context.lineWidth = 2 * scale;
            context.lineCap = "round";
            context.lineJoin = "round";
            context.beginPath();
            context.moveTo(firstPoint.x * scale, firstPoint.y * scale);
            nextPoints.forEach(point => {
              context.lineTo(point.x * scale, point.y * scale);
            });
            context.stroke();
            break;
        }
      });

    context.restore();
  };

  const renderPage = async (pageNumber: number) => {
    if (!pdfDocument || !canvasRef.current) return;

    const renderVersion = renderVersionRef.current + 1;
    renderVersionRef.current = renderVersion;
    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
    setIsLoading(true);
    let stage: PDFPreviewFailureStage = "page";

    try {
      const page = await pdfDocument.getPage(pageNumber);

      if (renderVersion !== renderVersionRef.current || !canvasRef.current)
        return;

      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      stage = "canvas";
      const context = canvas.getContext("2d");

      if (!context) throw new Error("Canvas2DUnavailable");

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      stage = "render";
      const renderTask = page.render({
        canvas,
        canvasContext: context,
        viewport,
      });
      renderTaskRef.current = renderTask;

      await renderTask.promise;

      if (renderVersion !== renderVersionRef.current) return;

      renderAnnotations(context, pageNumber);
      setRenderedURL(contentURL ?? null);
      page.cleanup();
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "RenderingCancelledException"
      ) {
        return;
      }

      if (renderVersion === renderVersionRef.current) {
        reportPreviewFailure(stage, error);
      }
    } finally {
      if (renderVersion === renderVersionRef.current) {
        renderTaskRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const getCanvasPoint = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    const displayScaleX = canvas.width / rect.width;
    const displayScaleY = canvas.height / rect.height;

    return {
      x: ((event.clientX - rect.left) * displayScaleX) / scale,
      y: ((event.clientY - rect.top) * displayScaleY) / scale,
    };
  };

  const handleCanvasMouseDown = (event: MouseEvent<HTMLCanvasElement>) => {
    if (currentTool === "cursor") return;

    const point = getCanvasPoint(event);

    if (!point) return;

    switch (currentTool) {
      case "highlight":
        setAnnotations(previous => [
          ...previous,
          {
            id: `annotation-${Date.now()}`,
            type: "highlight",
            page: currentPage,
            x: point.x,
            y: point.y,
            width: 120,
            height: 24,
          },
        ]);
        break;

      case "text": {
        const scrollContainer = scrollContainerRef.current;

        if (!scrollContainer) return;

        const rect = scrollContainer.getBoundingClientRect();
        setTextAnnotationDraft("");
        setTextAnnotationPopover({
          page: currentPage,
          x: point.x,
          y: point.y,
          left: event.clientX - rect.left + scrollContainer.scrollLeft,
          top: event.clientY - rect.top + scrollContainer.scrollTop,
        });
        break;
      }

      case "drawing":
        isDrawingRef.current = true;
        drawingPointsRef.current = [point];
        break;
    }
  };

  const handleSubmitTextAnnotation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!textAnnotationPopover || textAnnotationDraft.trim() === "") return;

    setAnnotations(previous => [
      ...previous,
      {
        id: `annotation-${Date.now()}`,
        type: "text",
        page: textAnnotationPopover.page,
        x: textAnnotationPopover.x,
        y: textAnnotationPopover.y,
        text: textAnnotationDraft.trim(),
      },
    ]);

    setTextAnnotationPopover(null);
    setTextAnnotationDraft("");
  };

  const handleCanvasMouseMove = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || currentTool !== "drawing") return;

    const point = getCanvasPoint(event);
    const previousPoint =
      drawingPointsRef.current[drawingPointsRef.current.length - 1];
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!point || !previousPoint || !context) return;

    drawingPointsRef.current.push(point);

    context.save();
    context.strokeStyle = "#ef4444";
    context.lineWidth = 2 * scale;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(previousPoint.x * scale, previousPoint.y * scale);
    context.lineTo(point.x * scale, point.y * scale);
    context.stroke();
    context.restore();
  };

  const handleCanvasMouseUp = () => {
    if (!isDrawingRef.current) return;

    isDrawingRef.current = false;
    const points = [...drawingPointsRef.current];
    const firstPoint = points[0];
    drawingPointsRef.current = [];

    if (points.length < 2 || !firstPoint) {
      return;
    }

    setAnnotations(previous => [
      ...previous,
      {
        id: `annotation-${Date.now()}`,
        type: "drawing",
        page: currentPage,
        x: firstPoint.x,
        y: firstPoint.y,
        points,
      },
    ]);
  };

  const applyAnnotationsToPdf = async () => {
    if (!pdfBytes) throw new Error("PDF is not loaded");

    const pdf = await PDFDocument.load(pdfBytes);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const characters = new Set(font.getCharacterSet());
    const pages = pdf.getPages();

    for (const annotation of annotations) {
      const page = pages[annotation.page - 1];

      if (!page) continue;

      const { height } = page.getSize();

      switch (annotation.type) {
        case "highlight":
          page.drawRectangle({
            x: annotation.x,
            y: height - annotation.y - (annotation.height ?? 24),
            width: annotation.width ?? 120,
            height: annotation.height ?? 24,
            color: rgb(1, 0.9, 0),
            opacity: 0.35,
          });
          break;

        case "text": {
          const text = annotation.text ?? "";

          if (
            [...text].every(character =>
              characters.has(character.codePointAt(0)!)
            )
          ) {
            page.drawText(text, {
              x: annotation.x,
              y: height - annotation.y,
              size: 16,
              font,
              color: rgb(0.07, 0.09, 0.15),
            });
          } else {
            // Preserve system-font glyphs that Helvetica cannot encode, as in the preview.
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");

            if (!context) throw new Error("Canvas context is unavailable");

            const density = 3;
            context.font = `${16 * density}px Arial`;
            const metrics = context.measureText(text);
            const left =
              Math.ceil(Math.max(0, metrics.actualBoundingBoxLeft)) + 3;
            const top = Math.ceil(metrics.actualBoundingBoxAscent) + 3;
            const bottom = Math.ceil(metrics.actualBoundingBoxDescent) + 3;
            canvas.width = Math.max(
              1,
              Math.ceil(
                Math.min(
                  metrics.actualBoundingBoxRight,
                  (page.getWidth() - annotation.x) * density
                )
              ) +
                left +
                3
            );
            canvas.height = top + bottom;
            context.font = `${16 * density}px Arial`;
            context.fillStyle = "#111827";
            context.fillText(text, left, top);
            const image = await pdf.embedPng(canvas.toDataURL("image/png"));
            page.drawImage(image, {
              x: annotation.x - left / density,
              y: height - annotation.y - bottom / density,
              width: canvas.width / density,
              height: canvas.height / density,
            });
          }

          break;
        }

        case "drawing":
          annotation.points?.slice(1).forEach((point, index) => {
            const previousPoint = annotation.points?.[index];

            if (!point || !previousPoint) return;

            page.drawLine({
              start: {
                x: previousPoint.x,
                y: height - previousPoint.y,
              },
              end: {
                x: point.x,
                y: height - point.y,
              },
              thickness: 2,
              color: rgb(0.94, 0.27, 0.27),
              opacity: 0.9,
            });
          });
          break;
      }
    }

    return new Uint8Array(await pdf.save());
  };

  const downloadPdfBytes = (bytes: Uint8Array, fileName: string) => {
    const pdfBytes = new Uint8Array(bytes);
    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], {
      type: "application/pdf",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = fileName.toLowerCase().endsWith(".pdf")
      ? fileName
      : `${fileName}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (annotations.length === 0) return;

    setIsApplyingAnnotations(true);

    try {
      const nextPdfBytes = await applyAnnotationsToPdf();
      const nextFile = new File(
        [nextPdfBytes],
        meta.name.toLowerCase().endsWith(".pdf")
          ? meta.name
          : `${meta.name}.pdf`,
        { type: "application/pdf" }
      );
      await file.onSave(nextFile);
      toast.success(t("workspace.notifications.pdfAnnotationsSaved"));
      setAnnotations([]);
    } catch (error) {
      toast.error(tError(error, t));
    } finally {
      setIsApplyingAnnotations(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfBytes) return;

    downloadPdfBytes(pdfBytes, meta.name);
    toast.success(t("workspace.notifications.pdfDownloaded"));
  };

  const handleDownloadAnnotatedPdf = async () => {
    if (!pdfBytes || annotations.length === 0) return;

    setIsApplyingAnnotations(true);

    try {
      const nextPdfBytes = await applyAnnotationsToPdf();
      downloadPdfBytes(nextPdfBytes, meta.name);
      toast.success(t("workspace.notifications.annotatedPdfDownloaded"));
    } catch (error) {
      toast.error(tError(error, t));
    } finally {
      setIsApplyingAnnotations(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;

      const target = event.target as HTMLElement | null;

      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable
      ) {
        return;
      }

      // Option can change event.key on macOS; preserve the physical zoom keys.
      const isZoomIn =
        event.key === "+" ||
        event.key === "=" ||
        event.code === "Equal" ||
        event.code === "NumpadAdd";
      const isZoomOut =
        event.key === "-" ||
        event.code === "Minus" ||
        event.code === "NumpadSubtract";

      if (isZoomIn || isZoomOut || event.key === "0") {
        if (
          !(event.metaKey || event.altKey) ||
          !isContentHoveredRef.current ||
          !scrollContainerRef.current ||
          !pdfDocument ||
          !isAvailable
        ) {
          return;
        }

        event.preventDefault();

        setScale(currentScale =>
          event.key === "0"
            ? 1
            : Math.max(
                0.5,
                Math.min(3, currentScale + (isZoomIn ? 0.25 : -0.25))
              )
        );

        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSave();

        return;
      }

      switch (event.key) {
        case "h":
        case "H":
          setCurrentTool(currentTool === "highlight" ? "cursor" : "highlight");
          break;
        case "t":
        case "T":
          setCurrentTool(currentTool === "text" ? "cursor" : "text");
          break;
        case "d":
        case "D":
          setCurrentTool(currentTool === "drawing" ? "cursor" : "drawing");
          break;
        case "Escape":
          setCurrentTool("cursor");
          break;
        case "ArrowLeft":
          setCurrentPage(page => Math.max(1, page - 1));
          break;
        case "ArrowRight":
          setCurrentPage(page => Math.min(totalPages, page + 1));
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentTool,
    totalPages,
    annotations.length,
    pdfBytes,
    pdfDocument,
    isAvailable,
  ]);

  useEffect(() => {
    if (!contentURL) return;

    let isCancelled = false;
    setIsLoading(true);
    setIsAvailable(true);
    setPreviewFailure(null);
    setPdfDocument(null);
    setPdfBytes(null);
    setTotalPages(0);
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | undefined;
    const controller = new AbortController();

    void (async () => {
      let stage: PDFPreviewFailureStage = "document";

      try {
        const url = new URL(contentURL);
        const isRemoteURL =
          url.protocol === "http:" || url.protocol === "https:";
        if (isRemoteURL) {
          const response = await requestRemote(contentURL, {
            signal: controller.signal,
          });
          const source = new Uint8Array(await response.arrayBuffer());

          if (isCancelled) return;

          loadingTask = pdfjs.getDocument({ data: source });
        } else {
          if (isCancelled) return;

          loadingTask = pdfjs.getDocument({ url: contentURL });
        }

        const pdf = await loadingTask.promise;
        stage = "data";
        const data = await pdf.getData();

        if (isCancelled) return;

        setPdfDocument(pdf);
        setPdfBytes(new Uint8Array(data));
        setTotalPages(pdf.numPages);

        setCurrentPage(page => Math.min(page, pdf.numPages));
      } catch (error) {
        if (!isCancelled) reportPreviewFailure(stage, error);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    })();

    return () => {
      isCancelled = true;
      controller.abort();
      renderVersionRef.current += 1;
      renderTaskRef.current?.cancel();
      void loadingTask?.destroy();
    };
  }, [contentURL]);

  useEffect(() => {
    void renderPage(currentPage);
  }, [pdfDocument, currentPage, scale, annotations]);

  return (
    <MaterialViewerFrame
      file={file}
      meta={meta}
      materialContentType={MaterialContentType.PDF}
      isContentLoading={
        (Boolean(contentURL) && renderedURL !== contentURL && isAvailable) ||
        isApplyingAnnotations
      }
      contentClassName="p-0 overflow-hidden"
      toolbarChildren={
        <>
          <ButtonGroup className="shrink-0">
            <Button
              aria-label={t("workspace.viewer.zoomOut")}
              disabled={scale <= 0.5 || isLoading}
              variant="outline"
              size="icon"
              className="h-7 w-7 px-0 [&_svg]:size-3.5"
              onClick={() =>
                setScale(currentScale => Math.max(0.5, currentScale - 0.25))
              }
            >
              <MinusIcon />
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  aria-label={t("workspace.viewer.resetZoom", {
                    percent: Math.round(scale * 100),
                  })}
                  disabled={isLoading}
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 px-0 [&_svg]:size-3.5"
                  onClick={() => setScale(1)}
                >
                  <RotateCcwIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.viewer.resetZoom", {
                  percent: Math.round(scale * 100),
                })}
              </TooltipContent>
            </Tooltip>
            <Button
              aria-label={t("workspace.viewer.zoomIn")}
              disabled={scale >= 3 || isLoading}
              variant="outline"
              size="icon"
              className="h-7 w-7 px-0 [&_svg]:size-3.5"
              onClick={() =>
                setScale(currentScale => Math.min(3, currentScale + 0.25))
              }
            >
              <PlusIcon />
            </Button>

            <Button
              aria-label={t("workspace.viewer.clearAnnotations")}
              disabled={annotations.length === 0 || isLoading}
              variant="outline"
              size="icon"
              className="h-7 w-7 px-0 [&_svg]:size-3.5"
              onClick={() => setAnnotations([])}
            >
              <EraserIcon />
            </Button>
          </ButtonGroup>
          <ButtonGroup className="shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  aria-label={t("workspace.viewer.previousPage")}
                  disabled={currentPage <= 1 || isLoading}
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 px-0 [&_svg]:size-3.5"
                  onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                >
                  <ChevronLeftIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.viewer.previousPage")}
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  aria-label={t("workspace.viewer.nextPage", {
                    current: currentPage,
                    total: totalPages || 1,
                  })}
                  disabled={currentPage >= totalPages || isLoading}
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 px-0 [&_svg]:size-3.5"
                  onClick={() =>
                    setCurrentPage(page => Math.min(totalPages, page + 1))
                  }
                >
                  <ChevronRightIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.viewer.nextPage", {
                  current: currentPage,
                  total: totalPages || 1,
                })}
              </TooltipContent>
            </Tooltip>
          </ButtonGroup>
          <ToggleGroup
            asChild
            type="single"
            value={currentTool}
            onValueChange={value =>
              setCurrentTool((value || "cursor") as AnnotationTool)
            }
            variant="outline"
            size="sm"
          >
            <ButtonGroup className="shrink-0 gap-0">
              <ToggleGroupItem
                className="h-7 w-7 min-w-0 bg-background px-0 [&_svg]:size-3.5"
                disabled={!pdfDocument || isLoading}
                value="highlight"
                aria-label={t("workspace.viewer.highlight")}
              >
                <HighlighterIcon />
              </ToggleGroupItem>
              <ToggleGroupItem
                className="h-7 w-7 min-w-0 bg-background px-0 [&_svg]:size-3.5"
                disabled={!pdfDocument || isLoading}
                value="text"
                aria-label={t("workspace.viewer.text")}
              >
                <TypeIcon />
              </ToggleGroupItem>
              <ToggleGroupItem
                className="h-7 w-7 min-w-0 bg-background px-0 [&_svg]:size-3.5"
                disabled={!pdfDocument || isLoading}
                value="drawing"
                aria-label={t("workspace.viewer.drawing")}
              >
                <PencilIcon />
              </ToggleGroupItem>
              <ToggleGroupItem
                className="h-7 w-7 min-w-0 bg-background px-0 [&_svg]:size-3.5"
                disabled={!pdfDocument || isLoading}
                value="cursor"
                aria-label={t("workspace.viewer.cancel")}
              >
                <MousePointer />
              </ToggleGroupItem>
            </ButtonGroup>
          </ToggleGroup>
        </>
      }
      fileMenuChildren={
        <>
          <DropdownMenuItem disabled={!pdfBytes} onSelect={handleDownloadPdf}>
            <DownloadIcon />
            {t("workspace.viewer.downloadPdf")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={annotations.length === 0 || isApplyingAnnotations}
            onSelect={handleDownloadAnnotatedPdf}
          >
            <DownloadIcon />
            {t("workspace.viewer.downloadAnnotatedPdf")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={annotations.length === 0 || isApplyingAnnotations}
            onSelect={handleSave}
          >
            <SaveIcon />
            {t("workspace.viewer.saveAnnotations")}
            <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
          </DropdownMenuItem>
        </>
      }
    >
      <div className="w-full h-full min-w-0 min-h-0 overflow-hidden flex flex-col bg-neutral-900">
        <div
          ref={scrollContainerRef}
          onPointerEnter={() => {
            isContentHoveredRef.current = true;
          }}
          onPointerLeave={() => {
            isContentHoveredRef.current = false;
          }}
          className="relative w-full min-w-0 flex-1 min-h-0 overflow-auto overscroll-contain bg-neutral-900 p-4"
          style={{ overscrollBehavior: "contain" }}
          onWheel={event => event.stopPropagation()}
        >
          {!isAvailable && (
            <div
              role="alert"
              data-pdf-error-stage={previewFailure?.stage}
              data-pdf-error-name={previewFailure?.name}
              data-pdf-error-status={previewFailure?.status}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-neutral-100"
            >
              <p>{t("workspace.viewer.failedPdfPreview")}</p>
              {previewFailure && (
                <p
                  data-testid="pdf-preview-diagnostic"
                  className="max-w-[min(32rem,100%)] break-all text-xs text-neutral-400"
                >
                  {previewFailure.stage} · {previewFailure.name}
                  {previewFailure.status === undefined
                    ? ""
                    : ` · HTTP ${previewFailure.status}`}
                </p>
              )}
              <Button variant="outline" size="sm" onClick={file.onRefresh}>
                {t("localDBRecovery.actions.retry")}
              </Button>
            </div>
          )}
          <div className="w-max min-w-full min-h-full flex items-start justify-center">
            <div className="shrink-0 bg-white shadow-lg">
              <canvas
                ref={canvasRef}
                className={`block max-w-none ${
                  currentTool === "cursor"
                    ? "cursor-default"
                    : "cursor-crosshair"
                }`}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseUp}
              />
            </div>
          </div>
          <Popover
            open={textAnnotationPopover !== null}
            onOpenChange={open => {
              if (open) return;

              setTextAnnotationPopover(null);
              setTextAnnotationDraft("");
            }}
          >
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                aria-label={t("workspace.viewer.textAnnotationPosition")}
                className="absolute size-1 -translate-x-1/2 -translate-y-1/2 opacity-0"
                style={{
                  left: textAnnotationPopover?.left ?? 0,
                  top: textAnnotationPopover?.top ?? 0,
                }}
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              side="right"
              className="w-72"
              onOpenAutoFocus={event => event.preventDefault()}
            >
              <form
                className="flex items-center gap-2"
                onSubmit={handleSubmitTextAnnotation}
              >
                <Input
                  autoFocus
                  value={textAnnotationDraft}
                  onChange={event => setTextAnnotationDraft(event.target.value)}
                  placeholder={t("workspace.viewer.inputText")}
                />
                <Button variant="secondary" type="submit" size="sm">
                  {t("workspace.viewer.add")}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setTextAnnotationPopover(null);
                    setTextAnnotationDraft("");
                  }}
                >
                  <XIcon />
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </MaterialViewerFrame>
  );
};

export default MaterialPDFViewerContent;
