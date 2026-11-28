import {
  ItemType as GraphQLItemType,
  SearchItemSortBy,
  SearchSortOrder,
  SearchSubShelfSortBy,
} from "@packages/api/graphql/generated/graphql";
import type { GetMyBlockPacksByParentSubShelfIdResponse } from "@packages/api/interfaces/blockPack.interface";
import { MaterialContentType } from "@packages/api/interfaces/enums";
import type { GetMyMaterialsByParentSubShelfIdResponse } from "@packages/api/interfaces/material.interface";
import type { GetMySubShelvesByPrevSubShelfIdResponse } from "@packages/api/interfaces/subShelf.interface";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { LRUCache } from "@packages/lib/cache/LRUCache";
import { MaxSearchLimit } from "@packages/lib/search/limits";
import {
  BlockPackNode,
  MaterialNode,
} from "@packages/lib/shelf/itemNodes.type";
import {
  RootShelfNode,
  SubShelfNode,
} from "@packages/lib/shelf/shelfNodes.type";
import { SubShelf } from "@packages/lib/shelf/subShelf";
import { ShelfTreeSummary } from "@packages/lib/shelf/summary.type";
import type { UUID } from "crypto";
import { RefObject, useCallback, useEffect, useState } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useSearchItemsLazyQuery } from "@packages/api/hooks/graphql/useSearchItems";
import { useSearchSubShelvesLazyQuery } from "@packages/api/hooks/graphql/useSearchSubShelves";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useMoveMySubShelf,
  useUpdateMySubShelfById,
} from "@/api/hooks/subShelf.hook";

interface UseSubShelfLogicProps {
  expandedShelvesRef: RefObject<LRUCache<string, ShelfTreeSummary>>;
  inputRef: RefObject<HTMLInputElement | null>;
  setFocusedNode: (
    node:
      | RootShelfNode
      | SubShelfNode
      | MaterialNode
      | BlockPackNode
      | undefined
  ) => void;
  forceUpdate: () => void;
}

export const useSubShelfLogic = ({
  expandedShelvesRef,
  inputRef,
  setFocusedNode,
  forceUpdate,
}: UseSubShelfLogicProps) => {
  const { t } = useTranslation();
  const createSubShelfByRootShelfId = useCreateSubShelfByRootShelfId();
  const updateMySubShelfById = useUpdateMySubShelfById();
  const deleteMySubShelfById = useDeleteMySubShelfById();
  const moveMySubShelf = useMoveMySubShelf();
  const [searchSubShelves] = useSearchSubShelvesLazyQuery();
  const [searchItems] = useSearchItemsLazyQuery();

  const [editingSubShelfNode, setEditingSubShelfNode] = useState<
    SubShelfNode | undefined
  >(undefined);
  const [editSubShelfName, setEditSubShelfName] = useState<string>("");
  const [originalSubShelfName, setOriginalSubShelfName] = useState<string>("");

  const expandSubShelf = useCallback(
    async (
      rootShelfNode: RootShelfNode,
      subShelfNode: SubShelfNode
    ): Promise<void> => {
      // the isExpanded may be modified if the user just drag and drop something in below the `subShelfNode`
      const childShelves: GetMySubShelvesByPrevSubShelfIdResponse["data"] = [];
      let shelfAfter: string | null | undefined;
      do {
        const result = await searchSubShelves({
          variables: {
            input: {
              query: "",
              rootShelfId: rootShelfNode.id,
              prevSubShelfId: subShelfNode.id,
              first: MaxSearchLimit,
              after: shelfAfter,
              sortBy: SearchSubShelfSortBy.Name,
              sortOrder: SearchSortOrder.Asc,
            },
          },
        });
        const connection = result.data?.searchSubShelves;
        childShelves.push(
          ...((connection?.searchEdges ?? []).map(
            edge => edge.node
          ) as unknown as typeof childShelves)
        );
        shelfAfter = connection?.searchPageInfo.hasNextPage
          ? connection.searchPageInfo.endEncodedSearchCursor
          : undefined;
      } while (shelfAfter);

      const items = [];
      let itemAfter: string | null | undefined;
      do {
        const result = await searchItems({
          variables: {
            input: {
              query: "",
              rootShelfId: rootShelfNode.id,
              parentSubShelfId: subShelfNode.id,
              first: MaxSearchLimit,
              after: itemAfter,
              sortBy: SearchItemSortBy.Relevance,
              sortOrder: SearchSortOrder.Asc,
            },
          },
        });
        const connection = result.data?.searchItems;
        items.push(
          ...((connection?.searchEdges ?? []).map(
            edge => edge.node
          ) as unknown as {
            id: UUID;
            name?: string;
            type: GraphQLItemType;
            parentSubShelfId: UUID;
            deletedAt?: Date | null;
            updatedAt: Date;
            createdAt: Date;
          }[])
        );
        itemAfter = connection?.searchPageInfo.hasNextPage
          ? connection.searchPageInfo.endEncodedSearchCursor
          : undefined;
      } while (itemAfter);

      const materials: GetMyMaterialsByParentSubShelfIdResponse["data"] = [];
      const blockPacks: GetMyBlockPacksByParentSubShelfIdResponse["data"] = [];
      for (const node of items) {
        if (node.type === GraphQLItemType.ItemTypeMaterial) {
          materials.push({
            id: node.id,
            parentSubShelfId: node.parentSubShelfId,
            name: node.name ?? "",
            size: 0,
            contentType: MaterialContentType.PlainText,
            parseMediaType: "",
            objectKey: "",
            deletedAt: node.deletedAt ?? null,
            updatedAt: node.updatedAt,
            createdAt: node.createdAt,
          });
        } else {
          blockPacks.push({
            id: node.id,
            parentSubShelfId: node.parentSubShelfId,
            name: node.name ?? "",
            icon: null,
            headerBackgroundURL: null,
            blockCount: 0,
            deletedAt: null,
            updatedAt: node.updatedAt,
            createdAt: node.createdAt,
          });
        }
      }
      SubShelf.initializeSubShelfNodesByResponse(
        rootShelfNode,
        subShelfNode,
        childShelves
      );
      SubShelf.initializeMaterialNodesByResponse(subShelfNode, materials);
      SubShelf.initializeBlockPackNodesByResponse(subShelfNode, blockPacks);
      subShelfNode.isExpanded = true;
      forceUpdate();
    },
    [SubShelf, searchItems, searchSubShelves]
  );

  const toggleSubShelf = (
    subShelfNode: SubShelfNode,
    reset: boolean = false
  ) => {
    subShelfNode.isOpen = reset ? false : !subShelfNode.isOpen;
    setFocusedNode(subShelfNode);
    forceUpdate();
  };

  const createSubShelf = useCallback(
    async (
      rootShelfId: UUID,
      prevSubShelfNode: SubShelfNode | null,
      name: string
    ): Promise<void> => {
      const shelfTreeSummary = expandedShelvesRef.current.get(rootShelfId);
      if (shelfTreeSummary === undefined) {
        throw new Error(
          `The given rootShelfId is not exist in the expandedShelvesRef`
        );
      }

      const userAgent = navigator.userAgent;
      const responseOfCreatingSubShelf =
        await createSubShelfByRootShelfId.mutateAsync({
          header: getClientRequestHeaders(userAgent),
          body: {
            rootShelfId: rootShelfId,
            prevSubShelfId: prevSubShelfNode?.id ?? null,
            name: name,
          },
          affected: {
            rootShelfId: rootShelfId,
            prevSubShelfId: prevSubShelfNode?.id ?? null,
          },
        });

      shelfTreeSummary.hasChanged = true;
      shelfTreeSummary.root.subShelfCount++;
      if (prevSubShelfNode !== null) {
        shelfTreeSummary.maxDepth = Math.max(
          shelfTreeSummary.maxDepth,
          prevSubShelfNode.path.length + 1
        );
        shelfTreeSummary.maxWidth = Math.max(
          shelfTreeSummary.maxWidth,
          Object.entries(prevSubShelfNode.children).length +
            Object.entries(prevSubShelfNode.materialNodes).length +
            1
        );
        const newPath = prevSubShelfNode.path;
        newPath.push(prevSubShelfNode.id);
        prevSubShelfNode.children[responseOfCreatingSubShelf.data.id as UUID] =
          {
            id: responseOfCreatingSubShelf.data.id as UUID,
            rootShelfId: rootShelfId,
            prevSubShelfId: prevSubShelfNode.id as UUID,
            name: name,
            path: newPath,
            updatedAt: responseOfCreatingSubShelf.data.createdAt,
            createdAt: responseOfCreatingSubShelf.data.createdAt,
            isExpanded: true,
            children: {},
            materialNodes: {},
            blockPackNodes: {},
            isOpen: false,
            nodeType: "SubShelf",
          };
      } else {
        shelfTreeSummary.maxDepth = Math.max(shelfTreeSummary.maxDepth, 1);
        shelfTreeSummary.maxWidth = Math.max(shelfTreeSummary.maxWidth, 1);
        shelfTreeSummary.root.children[
          responseOfCreatingSubShelf.data.id as UUID
        ] = {
          id: responseOfCreatingSubShelf.data.id as UUID,
          rootShelfId: rootShelfId,
          prevSubShelfId: null,
          name: name,
          path: [],
          updatedAt: responseOfCreatingSubShelf.data.createdAt,
          createdAt: responseOfCreatingSubShelf.data.createdAt,
          isExpanded: true,
          children: {},
          materialNodes: {},
          blockPackNodes: {},
          isOpen: false,
          nodeType: "SubShelf",
        };
      }
      forceUpdate();
    },
    [expandedShelvesRef, createSubShelfByRootShelfId]
  );

  const isNewSubShelfName = useCallback((): boolean => {
    return (
      editSubShelfName !== originalSubShelfName &&
      editSubShelfName.trim() !== ""
    );
  }, [editSubShelfName, originalSubShelfName]);

  const isSubShelfNodeEditing = useCallback(
    (subShelfId: UUID): boolean => {
      return !!editingSubShelfNode && editingSubShelfNode.id === subShelfId;
    },
    [editingSubShelfNode]
  );

  const startRenamingSubShelfNode = useCallback(
    (subShelfNode: SubShelfNode): void => {
      setEditingSubShelfNode(subShelfNode);
      setOriginalSubShelfName(subShelfNode.name);
      setEditSubShelfName(subShelfNode.name);
    },
    [setEditingSubShelfNode, setOriginalSubShelfName, setEditSubShelfName]
  );

  const cancelRenamingSubShelfNode = useCallback((): void => {
    setEditingSubShelfNode(undefined);
    setOriginalSubShelfName("");
    setEditSubShelfName("");
  }, [setEditingSubShelfNode, setOriginalSubShelfName, setEditSubShelfName]);

  const renameEditingSubShelf = useCallback(async (): Promise<void> => {
    const editingNode = editingSubShelfNode;
    if (!editingNode) return;

    if (editSubShelfName === originalSubShelfName) {
      cancelRenamingSubShelfNode();
      return;
    }

    if (editSubShelfName.trim() === "") {
      toast.error(t("workspace.notifications.invalidSubShelfName"));
      cancelRenamingSubShelfNode();
      return;
    }

    const previousName = editingNode.name;
    editingNode.name = editSubShelfName;
    setEditingSubShelfNode(prev =>
      prev ? { ...prev, name: editSubShelfName } : undefined
    );
    forceUpdate();

    try {
      const response = await updateMySubShelfById.mutateAsync({
        header: getClientRequestHeaders(navigator.userAgent),
        body: {
          subShelfId: editingNode.id,
          values: {
            name: editSubShelfName,
          },
        },
        affected: {
          rootShelfId: editingNode.rootShelfId,
          prevSubShelfId: editingNode.prevSubShelfId,
        },
      });
      if (response.success === false) throw response.exception;
      toast.success(
        t("workspace.notifications.renamed", { name: editSubShelfName })
      );
    } catch (error) {
      editingNode.name = previousName;
      forceUpdate();
      toast.error(tError(error, t));
    } finally {
      cancelRenamingSubShelfNode();
    }
  }, [
    cancelRenamingSubShelfNode,
    editSubShelfName,
    editingSubShelfNode,
    forceUpdate,
    originalSubShelfName,
    setEditingSubShelfNode,
    updateMySubShelfById,
  ]);

  const renameSubShelf = useCallback(
    async (subShelf: SubShelfNode, name: string): Promise<void> => {
      const nextName = name.trim();
      if (nextName === "") throw new Error("invalid sub shelf name");
      if (subShelf.name === nextName) return;
      const previousName = subShelf.name;
      subShelf.name = nextName;
      forceUpdate();
      try {
        const response = await updateMySubShelfById.mutateAsync({
          header: getClientRequestHeaders(navigator.userAgent),
          body: {
            subShelfId: subShelf.id,
            values: {
              name: nextName,
            },
          },
          affected: {
            rootShelfId: subShelf.rootShelfId,
            prevSubShelfId: subShelf.prevSubShelfId,
          },
        });
        if (response.success === false) throw response.exception;
      } catch (error) {
        subShelf.name = previousName;
        forceUpdate();
        throw error;
      }
    },
    [forceUpdate, updateMySubShelfById]
  );

  // trigger for listen and auto focus the input with ref of inputRef declared in the top
  useEffect(() => {
    // blur the focusing rename input if the user click other places in the screen
    const handleClickOutside = async (event: MouseEvent) => {
      if (
        editingSubShelfNode &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        await renameEditingSubShelf();
      }
    };

    if (editingSubShelfNode) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    // force to focus on the rename input after 500 ms
    const focusInputBeforeRenameTimeout = setTimeout(() => {
      if (editingSubShelfNode && inputRef.current) {
        inputRef.current.focus();
      }
    }, 500);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      clearTimeout(focusInputBeforeRenameTimeout);
    };
  }, [editingSubShelfNode, renameEditingSubShelf]);

  const deleteSubShelf = useCallback(
    async (
      prevSubShelfNode: SubShelfNode | null,
      subShelfNode: SubShelfNode
    ): Promise<void> => {
      const shelfTreeSummary = expandedShelvesRef.current.get(
        subShelfNode.rootShelfId
      );
      if (shelfTreeSummary === undefined) {
        throw new Error(
          `subShelfNode not found in one of the children of rootShelfNode`
        );
      }

      const userAgent = navigator.userAgent;
      await deleteMySubShelfById.mutateAsync({
        header: getClientRequestHeaders(userAgent),
        body: {
          subShelfId: subShelfNode.id,
        },
        affected: {
          rootShelfId: subShelfNode.rootShelfId,
          prevSubShelfId: subShelfNode.prevSubShelfId,
        },
      });

      if (prevSubShelfNode === null) {
        delete shelfTreeSummary.root.children[subShelfNode.id];
      } else {
        delete prevSubShelfNode.children[subShelfNode.id];
      }
      shelfTreeSummary.hasChanged = true;
      forceUpdate();
    },
    [expandedShelvesRef, deleteMySubShelfById]
  );

  const moveSubShelf = useCallback(
    async (
      prevSubShelfNode: SubShelfNode | null,
      sourceSubShelfNode: SubShelfNode,
      destinationRootShelfNode: RootShelfNode,
      destinationSubShelfNode: SubShelfNode | null
    ): Promise<void> => {
      const sourceSummary = expandedShelvesRef.current.get(
        sourceSubShelfNode.rootShelfId
      );
      if (sourceSummary === undefined) {
        throw new Error(
          `the sourceSubShelfNode does not belong to any valid root shelf node`
        );
      }
      const destinationSummary = expandedShelvesRef.current.get(
        destinationRootShelfNode.id
      );
      if (destinationSummary === undefined) {
        throw new Error(
          `the destinationSubShelfNode does not belong to any valid root shelf node or destinationRootShelfNode does not exist`
        );
      }

      if (
        destinationSubShelfNode !== null &&
        destinationSummary.root.id !== destinationSubShelfNode.rootShelfId
      ) {
        throw new Error(
          `the destinationSummary does not contain destinationSubShelfNode`
        );
      }
      if (
        sourceSubShelfNode !== null &&
        sourceSummary.root.id !== sourceSubShelfNode.rootShelfId
      ) {
        throw new Error(
          `the sourceSummary does not contain sourceSubShelfNode`
        );
      }

      const { childSubShelfNodes } =
        SubShelf.getAllChildSubShelfNodesAndMaterialNodes(sourceSubShelfNode);
      const childSubShelfIds = childSubShelfNodes.map(val => val.id);

      const userAgent = navigator.userAgent;
      await moveMySubShelf.mutateAsync({
        header: getClientRequestHeaders(userAgent),
        body: {
          sourceRootShelfId: sourceSubShelfNode.rootShelfId,
          sourceSubShelfId: sourceSubShelfNode.id,
          destinationRootShelfId: destinationRootShelfNode.id,
          destinationSubShelfId: destinationSubShelfNode?.id ?? null,
        },
        affected: {
          rootShelfId: sourceSubShelfNode.rootShelfId,
          childSubShelfIds: childSubShelfIds,
        },
      });

      const deletedSubShelfNode = sourceSubShelfNode;
      SubShelf.deleteSubShelfNode(
        sourceSummary,
        prevSubShelfNode,
        sourceSubShelfNode
      );
      SubShelf.insertSubShelfNode(
        destinationSummary,
        destinationSubShelfNode,
        deletedSubShelfNode
      );
      if (sourceSubShelfNode.rootShelfId !== destinationRootShelfNode.id) {
        deletedSubShelfNode.rootShelfId = destinationRootShelfNode.id;
      }
      deletedSubShelfNode.prevSubShelfId = destinationSubShelfNode?.id ?? null;
      forceUpdate();
    },
    [expandedShelvesRef, SubShelf, moveMySubShelf]
  );

  return {
    expandSubShelf: expandSubShelf,
    toggleSubShelf: toggleSubShelf,
    createSubShelf: createSubShelf,
    editSubShelfName: editSubShelfName,
    setEditSubShelfName: setEditSubShelfName,
    isNewSubShelfName: isNewSubShelfName,
    isSubShelfNodeEditing: isSubShelfNodeEditing,
    isAnySubShelfNodeEditing: editingSubShelfNode !== undefined,
    startRenamingSubShelfNode: startRenamingSubShelfNode,
    cancelRenamingSubShelfNode: cancelRenamingSubShelfNode,
    renameEditingSubShelf: renameEditingSubShelf,
    renameSubShelf: renameSubShelf,
    deleteSubShelf: deleteSubShelf,
    moveSubShelf: moveSubShelf,
  };
};
