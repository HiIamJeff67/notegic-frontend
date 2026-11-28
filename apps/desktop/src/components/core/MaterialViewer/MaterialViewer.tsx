import { MaterialContentType } from "@packages/api/interfaces/enums";
import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import { lazy, Suspense, useMemo } from "react";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import MaterialAudioViewerContent from "./MaterialAudioViewerContent";
import MaterialImageViewerContent from "./MaterialImageViewerContent";
import MaterialTextViewerContent from "./MaterialTextViewerContent";
import MaterialUnsupportedViewerContent from "./MaterialUnsupportedViewerContent";
import MaterialVideoViewerContent from "./MaterialVideoViewerContent";
import type { MaterialFileState } from "./MaterialViewerFrame";

// Route loaders also import this module during SSR. Load browser-only PDF.js
// only when the client actually renders a PDF.
const MaterialPDFViewerContent = lazy(
  () => import("./MaterialPDFViewerContent")
);

interface MaterialViewerProps {
  materialMeta: MaterialMeta;
  file: MaterialFileState;
}

const MaterialViewer = ({ materialMeta, file }: MaterialViewerProps) => {
  const materialContentType = useMemo(() => {
    const mediaType = materialMeta.contentType.trim().toLowerCase();

    return Object.values(MaterialContentType).find(
      contentType => contentType === mediaType
    );
  }, [materialMeta.contentType]);

  return (
    <Suspense fallback={<LoadingCover />}>
      <div className="w-full h-full min-w-0 min-h-0 overflow-hidden">
        {(() => {
          switch (materialContentType) {
            case MaterialContentType.PNG:
            case MaterialContentType.JPG:
            case MaterialContentType.JPEG:
            case MaterialContentType.GIF:
            case MaterialContentType.SVG:
            case MaterialContentType.WebP:
              return (
                <MaterialImageViewerContent
                  file={file}
                  meta={materialMeta}
                  materialContentType={materialContentType}
                />
              );
            case MaterialContentType.MP4:
            case MaterialContentType.WebM:
              return (
                <MaterialVideoViewerContent
                  file={file}
                  meta={materialMeta}
                  materialContentType={materialContentType}
                />
              );
            case MaterialContentType.MP3:
              return (
                <MaterialAudioViewerContent
                  file={file}
                  meta={materialMeta}
                  materialContentType={materialContentType}
                />
              );
            case MaterialContentType.PDF:
              return (
                <MaterialPDFViewerContent meta={materialMeta} file={file} />
              );
            case MaterialContentType.JSON:
            case MaterialContentType.Markdown:
            case MaterialContentType.PlainText:
            case MaterialContentType.HTML:
              return (
                <MaterialTextViewerContent
                  file={file}
                  meta={materialMeta}
                  materialContentType={materialContentType}
                />
              );
            default:
              return (
                <MaterialUnsupportedViewerContent
                  file={file}
                  meta={materialMeta}
                  materialContentType={materialContentType}
                />
              );
          }
        })()}
      </div>
    </Suspense>
  );
};

export default MaterialViewer;
