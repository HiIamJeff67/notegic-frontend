import { MaterialMeta } from "@packages/reducers/materialMeta.reducer";
import { Suspense } from "react";
import MaterialViewer from "../../../components/core/MaterialViewer/MaterialViewer";
import type { MaterialFileState } from "../../../components/core/MaterialViewer/MaterialViewerFrame";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { pageTitle } from "@/seo/pageTitle";
import { useSaveMyMaterialById } from "@/api/hooks/material.hook";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useShelfItem } from "@/hooks";
import ItemPath from "@/components/paths/ItemPath/ItemPath";

interface MaterialViewerPageProps {
  materialMeta: MaterialMeta;
  file: Omit<MaterialFileState, "onSave" | "path">;
}

const MaterialViewerPage = ({
  materialMeta,
  file,
}: MaterialViewerPageProps) => {
  usePageTitle(pageTitle(materialMeta.name || "Material"));
  const shelf = useShelfItem();
  const save = useSaveMyMaterialById();
  const meta = {
    ...materialMeta,
    name: shelf.isItemNodeEditing(materialMeta.id)
      ? shelf.editItemName
      : materialMeta.name,
  };

  return (
    <Suspense fallback={<LoadingCover />}>
      <MaterialViewer
        key={`${materialMeta.id}:${materialMeta.parentId}:${materialMeta.rootId}`}
        materialMeta={meta}
        file={{
          ...file,
          onSave: async contentFile => {
            await save.mutateAsync({
              header: getClientRequestHeaders(navigator.userAgent),
              body: { materialId: meta.id, contentFile },
              affected: { parentSubShelfId: meta.parentId },
            });
          },
          path: (
            <ItemPath
              parentSubShelfId={meta.parentId}
              itemId={meta.id}
              itemType="Material"
              path={meta.path}
              summary={shelf.expandedShelves.get(meta.rootId.toString())}
            />
          ),
        }}
      />
    </Suspense>
  );
};

export default MaterialViewerPage;
