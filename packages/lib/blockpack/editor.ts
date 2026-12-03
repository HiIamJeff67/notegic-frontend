import {
  BlockNoteEditor,
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  defaultStyleSpecs,
  createExtension,
  type PartialBlock,
} from "@blocknote/core";
import {
  withCollaboration,
  YSyncExtension,
  YUndoExtension,
  type CollaborationOptions,
} from "@blocknote/core/yjs";
import { createReactDiagramBlockSpec } from "@blocknote/diagram-block";
import { createReactInlineMathSpec } from "@blocknote/math-block";
import type { Plugin } from "@tiptap/pm/state";
import { yUndoPluginKey } from "y-prosemirror";
import { codeBlockShortcut } from "@lib/blockpack/extensions/codeblock";
import { headingShortcuts } from "@lib/blockpack/extensions/heading";
import { syntaxHighlighting } from "@lib/blockpack/extensions/syntaxHighlighting";
import { calendarBlockSpec } from "@lib/blockpack/specs/calendar.spec";
import { codeBlockSpec } from "@lib/blockpack/specs/codeBlock.spec";
import { mathBlockSpec } from "@lib/blockpack/specs/mathBlock.spec";

export const createBlockPackSchema = () =>
  BlockNoteSchema.create({
    blockSpecs: {
      ...NotegicBlockPackEditor.notegicBlockNoteBlockSpecs,
      mathBlock: mathBlockSpec,
      diagram: createReactDiagramBlockSpec(),
      calendar: calendarBlockSpec,
    },
    inlineContentSpecs: {
      ...defaultInlineContentSpecs,
      math: createReactInlineMathSpec(),
    },
    styleSpecs: defaultStyleSpecs,
  });

const historyShortcuts = createExtension({
  key: "notegic-history-shortcuts",
  keyboardShortcuts: {
    "Ctrl-z": ({ editor }) => editor.undo(),
    "Ctrl-Shift-z": ({ editor }) => editor.redo(),
    "Ctrl-y": ({ editor }) => editor.redo(),
  },
});

type NotegicBlockPackEditorOptions = {
  initialContent?: PartialBlock<any, any, any>[];
  trailingBlock?: boolean;
  schema?: BlockNoteSchema<any, any, any>;
  collaboration?: CollaborationOptions;
};

export class NotegicBlockPackEditor {
  static notegicBlockNoteBlockSpecs = {
    paragraph: defaultBlockSpecs.paragraph,
    heading: defaultBlockSpecs.heading,
    quote: defaultBlockSpecs.quote,
    bulletListItem: defaultBlockSpecs.bulletListItem,
    numberedListItem: defaultBlockSpecs.numberedListItem,
    checkListItem: defaultBlockSpecs.checkListItem,
    toggleListItem: defaultBlockSpecs.toggleListItem,
    image: defaultBlockSpecs.image,
    video: defaultBlockSpecs.video,
    audio: defaultBlockSpecs.audio,
    file: defaultBlockSpecs.file,
    table: defaultBlockSpecs.table,
    codeBlock: codeBlockSpec,
  } as const;

  static create({
    initialContent,
    trailingBlock = true,
    schema,
    collaboration,
  }: NotegicBlockPackEditorOptions) {
    const options = {
      schema: schema ?? createBlockPackSchema(),
      extensions: [
        syntaxHighlighting,
        codeBlockShortcut,
        headingShortcuts,
        historyShortcuts,
      ],
      trailingBlock,
    };
    const editor = BlockNoteEditor.create(
      collaboration
        ? withCollaboration({ ...options, collaboration })
        : { ...options, initialContent }
    ) as BlockNoteEditor<any, any, any>;
    const syncPlugin: Plugin | undefined =
      editor.getExtension(YSyncExtension)?.prosemirrorPlugins[0];
    if (syncPlugin?.spec.view) {
      const createView = syncPlugin.spec.view;
      syncPlugin.spec.view = view => {
        const pluginView = createView(view);
        const update = pluginView.update;
        // Presence/selection updates must not write an unchanged document back into Yjs.
        if (update)
          pluginView.update = (view, previous) => {
            if (!view.state.doc.eq(previous.doc)) update(view, previous);
          };
        return pluginView;
      };
    }
    const undoPlugin =
      editor.getExtension(YUndoExtension)?.prosemirrorPlugins[0];
    if (undoPlugin?.spec.view) {
      const createView = undoPlugin.spec.view;
      undoPlugin.spec.view = view => {
        const manager = yUndoPluginKey.getState(view.state)?.undoManager;
        // Tiptap reuses plugin state after yUndoPlugin destroys its view.
        if (
          manager &&
          !manager.doc.isDestroyed &&
          !manager.trackedOrigins.has(manager)
        ) {
          manager.trackedOrigins.add(manager);
          manager.doc.on("afterTransaction", manager.afterTransactionHandler);
          manager.doc.on("destroy", manager.destroy);
        }
        return createView(view);
      };
    }
    return editor;
  }
}

export const notegicBlockPackSchema = createBlockPackSchema();
