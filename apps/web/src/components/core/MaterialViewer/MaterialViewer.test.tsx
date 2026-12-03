import { getDefaultMaterialMeta } from "@packages/reducers/materialMeta.reducer";
import { renderToString } from "react-dom/server";
import MaterialViewer from "@/components/core/MaterialViewer/MaterialViewer";

jest.mock(
  "@packages/components/covers/LoadingCover/LoadingCover",
  () => () => null
);
jest.mock(
  "@/components/core/MaterialViewer/MaterialImageViewerContent",
  () => () => <p>Image viewer</p>
);
jest.mock(
  "@/components/core/MaterialViewer/MaterialAudioViewerContent",
  () => () => null
);
jest.mock(
  "@/components/core/MaterialViewer/MaterialVideoViewerContent",
  () => () => null
);
jest.mock(
  "@/components/core/MaterialViewer/MaterialTextViewerContent",
  () => () => <p>Text viewer</p>
);
jest.mock(
  "@/components/core/MaterialViewer/MaterialUnsupportedViewerContent",
  () => () => null
);
jest.mock("@/components/core/MaterialViewer/MaterialPDFViewerContent", () => {
  throw new Error("Browser-only PDF module evaluated during SSR");
});

test.each([
  "text/plain",
  "image/png",
])("imports and server-renders %s without evaluating the PDF module", contentType => {
  const meta = getDefaultMaterialMeta(
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000002"
  );
  const html = renderToString(
    <MaterialViewer
      materialMeta={{ ...meta, contentType }}
      file={{
        isLoading: false,
        isError: false,
        onRefresh: () => {},
        onSave: async () => {},
      }}
    />
  );
  expect(html).toContain(
    contentType === "text/plain" ? "Text viewer" : "Image viewer"
  );
});
