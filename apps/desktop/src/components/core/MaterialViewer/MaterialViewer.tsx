import { MaterialContentType } from "@packages/api/interfaces/enums";
import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import { lazy, Suspense, useMemo } from "react";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import MaterialAudioViewerContent from "@/components/core/MaterialViewer/MaterialAudioViewerContent";
import MaterialImageViewerContent from "@/components/core/MaterialViewer/MaterialImageViewerContent";
import MaterialTextViewerContent from "@/components/core/MaterialViewer/MaterialTextViewerContent";
import MaterialUnsupportedViewerContent from "@/components/core/MaterialViewer/MaterialUnsupportedViewerContent";
import MaterialVideoViewerContent from "@/components/core/MaterialViewer/MaterialVideoViewerContent";
import type { MaterialFileState } from "@/components/core/MaterialViewer/MaterialViewerFrame";

// Route loaders also import this module during SSR. Load browser-only PDF.js
// only when the client actually renders a PDF.
const MaterialPDFViewerContent = lazy(
  () => import("@/components/core/MaterialViewer/MaterialPDFViewerContent")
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
