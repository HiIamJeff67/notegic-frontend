import type { Block, PartialBlock } from "@blocknote/core";
import { SideMenuExtension } from "@blocknote/core/extensions";
import {
  BlockColorsItem,
  RemoveBlockItem,
  TableRowHeaderItem,
  TableColumnHeaderItem,
  DragHandleMenu,
  useBlockNoteEditor,
  SideMenu,
  type SideMenuProps,
  useDictionary,
  useExtension,
  useExtensionState,
  useEditorState,
} from "@blocknote/react";
import {
  components as blockNoteShadcnComponents,
  useShadCNComponentsContext,
} from "@blocknote/shadcn";
import toast from "@packages/components/toast/toast";
import { tError } from "@packages/i18n/error";
import { useTranslation } from "@packages/hooks/useTranslation";
import { EllipsisVerticalIcon, GripVerticalIcon } from "lucide-react";
import type { ReactNode } from "react";

const duplicateBlock = ({
  id: _id,
  children,
  ...block
}: Block<any, any, any>): PartialBlock<any, any, any> => ({
  ...block,
  children: children.map(duplicateBlock),
});

const BlockSideMenu = ({
  children,
}: SideMenuProps & { children?: ReactNode }) => {
  const dictionary = useDictionary();
  const editor = useBlockNoteEditor<any, any, any>();
  const components = useShadCNComponentsContext()!;
  const MenuItem = components.DropdownMenu.DropdownMenuItem;
  const { t } = useTranslation();
  const sideMenu = useExtension(SideMenuExtension);
  const block = useExtensionState(SideMenuExtension, {
    selector: state => state?.block,
  });
  const mathAlignment = useEditorState({
    editor,
    on: "change",
    selector: ({ editor }) =>
      block?.type === "mathBlock"
        ? (editor.getBlock(block.id)?.props.textAlignment ?? "center")
        : null,
  });

  if (!block || !editor.getBlock(block.id)) return null;

  const selection = editor.getSelection()?.blocks;
  const selected = selection?.some(item => item.id === block.id)
    ? selection
    : [block];
  const selectedIds = new Set(selected.map(item => item.id));

  const blocks = selected.filter(item => {
    for (
      let parent = editor.getParentBlock(item);
      parent;
      parent = editor.getParentBlock(parent)
    ) {
      if (selectedIds.has(parent.id)) return false;
    }

    return true;
  });

  const first = blocks[0];
  const last = blocks[blocks.length - 1];

  const contiguous = blocks.every(
    (item, index) =>
      index === 0 || editor.getNextBlock(blocks[index - 1])?.id === item.id
  );

  const previous = contiguous ? editor.getPrevBlock(first) : undefined;
  const next = contiguous ? editor.getNextBlock(last) : undefined;

  const swapBlocks = (direction: "up" | "down") => {
    const current = blocks
      .map(item => editor.getBlock(item.id))
      .filter((item): item is Block<any, any, any> => !!item);

    if (
      current.length !== blocks.length ||
      !current.every(
        (item, index) =>
          index === 0 || editor.getNextBlock(current[index - 1])?.id === item.id
      )
    )
      return;

    const neighbor =
      direction === "up"
        ? editor.getPrevBlock(current[0])
        : editor.getNextBlock(current[current.length - 1]);

    if (!neighbor) return;

    if (direction === "up")
      editor.replaceBlocks([neighbor, ...current], [...current, neighbor]);
    else editor.replaceBlocks([...current, neighbor], [neighbor, ...current]);
  };

  const copyBlocks = async () => {
    try {
      const html = editor.blocksToFullHTML(blocks);
      const text = editor.blocksToMarkdownLossy(blocks);
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      toast.success(t("workspace.notifications.copied"));
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <SideMenu>
      <blockNoteShadcnComponents.SideMenu.Button
        className="bn-button"
        label={dictionary.side_menu.drag_handle_label}
        draggable
        icon={<GripVerticalIcon className="size-4" aria-hidden="true" />}
        onDragStart={event => sideMenu.blockDragStart(event, block)}
        onDragEnd={() => sideMenu.blockDragEnd()}
      />
      {children}
      <blockNoteShadcnComponents.Generic.Menu.Root
        position="left"
        onOpenChange={isOpen => {
          if (isOpen) {
            sideMenu.freezeMenu();

            return;
          }

          sideMenu.unfreezeMenu();
        }}
      >
        <blockNoteShadcnComponents.Generic.Menu.Trigger>
          <blockNoteShadcnComponents.SideMenu.Button
            className="bn-button"
            label={t("common.more")}
            icon={
              <EllipsisVerticalIcon className="size-4" aria-hidden="true" />
            }
          />
        </blockNoteShadcnComponents.Generic.Menu.Trigger>
        <DragHandleMenu>
          <MenuItem className="bn-menu-item" onClick={copyBlocks}>
            {t("workspace.viewer.copyBlocks")}
          </MenuItem>
          <MenuItem
            className="bn-menu-item"
            onClick={() =>
              editor.insertBlocks(blocks.map(duplicateBlock), last, "after")
            }
          >
            {t("workspace.viewer.duplicateBlocks")}
          </MenuItem>
          <blockNoteShadcnComponents.Generic.Menu.Divider />
          <MenuItem
            className="bn-menu-item"
            disabled={!previous}
            onClick={() => swapBlocks("up")}
          >
            {t("workspace.viewer.moveBlockUp")}
          </MenuItem>
          <MenuItem
            className="bn-menu-item"
            disabled={!next}
            onClick={() => swapBlocks("down")}
          >
            {t("workspace.viewer.moveBlockDown")}
          </MenuItem>
          <MenuItem
            className="bn-menu-item"
            onClick={() =>
              editor.insertBlocks([{ type: "paragraph" }], first, "before")
            }
          >
            {t("workspace.viewer.insertBlockAbove")}
          </MenuItem>
          <MenuItem
            className="bn-menu-item"
            onClick={() =>
              editor.insertBlocks([{ type: "paragraph" }], last, "after")
            }
          >
            {t("workspace.viewer.insertBlockBelow")}
          </MenuItem>
          <blockNoteShadcnComponents.Generic.Menu.Divider />
          {block.type === "mathBlock" && (
            <blockNoteShadcnComponents.Generic.Menu.Root sub position="right">
              <blockNoteShadcnComponents.Generic.Menu.Trigger sub>
                <blockNoteShadcnComponents.Generic.Menu.Item
                  className="bn-menu-item"
                  subTrigger
                >
                  {t("workspace.viewer.mathAlignment")}
                </blockNoteShadcnComponents.Generic.Menu.Item>
              </blockNoteShadcnComponents.Generic.Menu.Trigger>
              <blockNoteShadcnComponents.Generic.Menu.Dropdown
                sub
                className="bn-menu-dropdown"
              >
                <blockNoteShadcnComponents.Generic.Menu.Item
                  checked={mathAlignment === "left"}
                  onClick={() =>
                    editor.updateBlock(block.id, {
                      props: { textAlignment: "left" },
                    })
                  }
                >
                  {t("workspace.viewer.alignLeft")}
                </blockNoteShadcnComponents.Generic.Menu.Item>
                <blockNoteShadcnComponents.Generic.Menu.Item
                  checked={mathAlignment === "center"}
                  onClick={() =>
                    editor.updateBlock(block.id, {
                      props: { textAlignment: "center" },
                    })
                  }
                >
                  {t("workspace.viewer.alignCenter")}
                </blockNoteShadcnComponents.Generic.Menu.Item>
                <blockNoteShadcnComponents.Generic.Menu.Item
                  checked={mathAlignment === "right"}
                  onClick={() =>
                    editor.updateBlock(block.id, {
                      props: { textAlignment: "right" },
                    })
                  }
                >
                  {t("workspace.viewer.alignRight")}
                </blockNoteShadcnComponents.Generic.Menu.Item>
              </blockNoteShadcnComponents.Generic.Menu.Dropdown>
            </blockNoteShadcnComponents.Generic.Menu.Root>
          )}
          <RemoveBlockItem>
            {dictionary.drag_handle.delete_menuitem}
          </RemoveBlockItem>
          <BlockColorsItem>
            {dictionary.drag_handle.colors_menuitem}
          </BlockColorsItem>
          <TableRowHeaderItem>
            {dictionary.drag_handle.header_row_menuitem}
          </TableRowHeaderItem>
          <TableColumnHeaderItem>
            {dictionary.drag_handle.header_column_menuitem}
          </TableColumnHeaderItem>
        </DragHandleMenu>
      </blockNoteShadcnComponents.Generic.Menu.Root>
    </SideMenu>
  );
};

export default BlockSideMenu;
