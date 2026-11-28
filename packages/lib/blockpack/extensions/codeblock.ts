import { type BlockNoteEditor, createExtension } from "@blocknote/core";

type ShortcutContext = {
  editor: BlockNoteEditor<any, any, any>;
};

const setCurrentBlockToCodeBlock = ({ editor }: ShortcutContext) => {
  const cursorPosition = editor.getTextCursorPosition();
  const blockSchema = editor.schema.blockSchema[cursorPosition.block.type];

  if (blockSchema.content !== "inline") {
    return false;
  }

  editor.updateBlock(cursorPosition.block, {
    type: "codeBlock",
    props: { language: "text" },
  });
  return true;
};

const indentCode = (editor: BlockNoteEditor<any, any, any>, outdent: boolean) =>
  editor.transact(tr => {
    const { $from, $to, empty } = tr.selection;
    if ($from.parent.type.name !== "codeBlock" || !$from.sameParent($to))
      return false;
    if (empty && !outdent) {
      tr.insertText("  ");
      return true;
    }
    const text = $from.parent.textContent;
    const start =
      $from.parentOffset === 0
        ? 0
        : text.lastIndexOf("\n", $from.parentOffset - 1) + 1;
    const end =
      !empty && text[$to.parentOffset - 1] === "\n"
        ? $to.parentOffset - 1
        : $to.parentOffset;
    const lines = [start];
    for (let index = start; index < end; index++) {
      if (text[index] === "\n") lines.push(index + 1);
    }
    const selection = tr.selection;
    const mappingStart = tr.mapping.maps.length;
    for (const offset of lines.reverse()) {
      const position = $from.start() + offset;
      if (outdent) {
        const spaces =
          text[offset] === "\t"
            ? 1
            : (text.slice(offset, offset + 2).match(/^ {1,2}/)?.[0].length ??
              0);
        if (spaces) tr.delete(position, position + spaces);
      } else {
        tr.insertText("  ", position);
      }
    }
    tr.setSelection(selection.map(tr.doc, tr.mapping.slice(mappingStart)));
    return true;
  });

export const codeBlockShortcut = createExtension({
  key: "notegic-block-pack-code-block-shortcut",
  runsBefore: ["code-block-keyboard-shortcuts", "default"],
  keyboardShortcuts: {
    Tab: ({ editor }) => indentCode(editor, false),
    "Shift-Tab": ({ editor }) => indentCode(editor, true),
    "Mod-Alt-c": setCurrentBlockToCodeBlock,
    "Ctrl-Alt-c": setCurrentBlockToCodeBlock,
  },
});
