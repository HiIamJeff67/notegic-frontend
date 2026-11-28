import {
  BlockMathMLElement,
  createReactMathBlockSpec,
  MathBlockPreviewWithPopup,
} from "@blocknote/math-block";
import { createReactBlockSpec } from "@blocknote/react";

const base = createReactMathBlockSpec();

export const mathBlockSpec = createReactBlockSpec(
  {
    ...base.config,
    propSchema: {
      textAlignment: {
        default: "center",
        values: ["left", "center", "right"] as const,
      },
    },
  },
  {
    ...base.implementation,
    render: MathBlockPreviewWithPopup,
    toExternalHTML: BlockMathMLElement,
  },
  base.extensions
)();
