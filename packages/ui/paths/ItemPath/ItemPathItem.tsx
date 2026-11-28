import {
  BreadcrumbItem,
  BreadcrumbSeparator,
} from "@packages/components/shadcn/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/components/shadcn/dropdown-menu";
import { tError } from "@packages/i18n/error";
import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import {
  BlockPackNode,
  MaterialNode,
} from "@packages/lib/shelf/itemNodes.type";
import {
  RootShelfNode,
  SubShelfNode,
} from "@packages/lib/shelf/shelfNodes.type";
import toast from "@packages/components/toast/toast";

import { ChevronRightIcon } from "lucide-react";
import { useCallback } from "react";
import { Fragment } from "react";
import {
  BlockPackIcon,
  MaterialIcon,
  SubShelfIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";

import { useTranslation } from "@packages/hooks/useTranslation";

export interface ItemPathActions {
  onOpenBlockPack: (node: BlockPackNode) => void;
  onOpenMaterial: (node: MaterialNode, parent: SubShelfNode) => void;
  onOpenSubShelf: (root: RootShelfNode, node: SubShelfNode) => Promise<void>;
}
interface ItemPathItemProps extends ItemPathActions {
  rootShelfNode: RootShelfNode;
  subShelfNode: SubShelfNode;
  isScrollable?: boolean;
}

const ItemPathItem = ({
  rootShelfNode,
  subShelfNode,
  isScrollable = false,
  onOpenBlockPack,
  onOpenMaterial,
  onOpenSubShelf,
}: ItemPathItemProps) => {
  const { t } = useTranslation();

  const handleBlockPackOnClick = useCallback(
    (current: BlockPackNode) => {
      try {
        onOpenBlockPack(current);
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [onOpenBlockPack]
  );

  const handleMaterialOnClick = useCallback(
    (current: MaterialNode, parent: SubShelfNode) => {
      try {
        onOpenMaterial(current, parent);
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [onOpenMaterial]
  );

  return (
    <Fragment>
      <BreadcrumbSeparator />
      <BreadcrumbItem className={isScrollable ? "shrink-0" : "min-w-0"}>
        <DropdownMenu>
          <DropdownMenuTrigger className="max-w-full select-none font-semibold text-secondary-foreground/80 hover:underline">
            <span
              className={
                isScrollable
                  ? "whitespace-nowrap"
                  : "block max-w-[min(20vw,10rem)] truncate"
              }
            >
              {subShelfNode.name}
            </span>
          </DropdownMenuTrigger>
          {(Object.entries(subShelfNode.children).length !== 0 ||
            Object.entries(subShelfNode.blockPackNodes).length !== 0 ||
            Object.entries(subShelfNode.materialNodes).length !== 0) && (
            <DropdownMenuContent className="max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
              {Object.entries(subShelfNode.children)
                .sort(([, left], [, right]) => compareEntityNames(left, right))
                .map(([id, child]) => {
                  return (
                    <DropdownMenuItem
                      key={id}
                      onClick={async () => {
                        await onOpenSubShelf(rootShelfNode, child);
                      }}
                    >
                      <SubShelfIcon />
                      <ChevronRightIcon />
                      <span>{child.name}</span>
                    </DropdownMenuItem>
                  );
                })}
              {Object.entries(subShelfNode.blockPackNodes)
                .sort(([, left], [, right]) => compareEntityNames(left, right))
                .map(([id, blockPackNode]) => {
                  return (
                    <DropdownMenuItem
                      key={id}
                      onClick={() => handleBlockPackOnClick(blockPackNode)}
                    >
                      <BlockPackIcon />
                      {blockPackNode.name}
                    </DropdownMenuItem>
                  );
                })}
              {Object.entries(subShelfNode.materialNodes)
                .sort(([, left], [, right]) => compareEntityNames(left, right))
                .map(([id, materialNode]) => {
                  return (
                    <DropdownMenuItem
                      key={id}
                      onClick={() =>
                        handleMaterialOnClick(materialNode, subShelfNode)
                      }
                    >
                      <MaterialIcon />
                      {materialNode.name}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuContent>
          )}
        </DropdownMenu>
      </BreadcrumbItem>
    </Fragment>
  );
};

export default ItemPathItem;
