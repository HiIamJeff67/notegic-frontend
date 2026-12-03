import { MaterialContentType } from "@packages/api/interfaces/enums";
import { useTranslation } from "@packages/hooks/useTranslation";
import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import MaterialViewerFrame, {
  type MaterialFileState,
} from "@/components/core/MaterialViewer/MaterialViewerFrame";

interface MaterialUnsupportedViewerContentProps {
  meta: MaterialMeta;
  file: MaterialFileState;
  materialContentType: MaterialContentType | undefined;
}

const MaterialUnsupportedViewerContent = ({
  meta,
  file,
  materialContentType,
}: MaterialUnsupportedViewerContentProps) => {
  const { t } = useTranslation();

  return (
    <MaterialViewerFrame
      file={file}
      meta={meta}
      materialContentType={materialContentType}
      contentClassName="p-8 overflow-auto"
    >
      {(meta.localContentURL ?? meta.downloadURL) && (
        <a
          href={meta.localContentURL ?? meta.downloadURL ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="underline text-primary"
        >
          {t("workspace.viewer.openFileNewTab")}
        </a>
      )}
    </MaterialViewerFrame>
  );
};

export default MaterialUnsupportedViewerContent;
