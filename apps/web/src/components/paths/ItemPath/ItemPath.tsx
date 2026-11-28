import Path, {
  type ItemPathProps,
} from "@packages/components/paths/ItemPath/ItemPath";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import { useAppRouter, useShelfItem } from "@/hooks";
export default function ItemPath(
  props: Omit<
    ItemPathProps,
    "onOpenBlockPack" | "onOpenMaterial" | "onOpenSubShelf"
  >
) {
  const router = useAppRouter();
  const shelves = useShelfItem();
  return (
    <Path
      {...props}
      onOpenBlockPack={node => {
        shelves.toggleBlockPack(node);
        router.push(WebURLPathDictionary.app.blockPackEditor._(node.id));
      }}
      onOpenMaterial={(node, parent) => {
        router.push(
          WebURLPathDictionary.app.materialViewer.byId(
            node.id,
            parent.id,
            parent.rootShelfId
          )
        );
        shelves.toggleMaterial(node);
      }}
      onOpenSubShelf={async (root, node) => {
        if (!node.isExpanded) await shelves.expandSubShelf(root, node);
        shelves.toggleSubShelf(node);
      }}
    />
  );
}
