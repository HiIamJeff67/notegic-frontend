import { SyntaxHighlightingExtension } from "@blocknote/core/extensions";
import { getCodeHighlighter } from "@lib/code/codeHighlighter";

export const syntaxHighlighting = SyntaxHighlightingExtension({
  createHighlighter: getCodeHighlighter,
});
