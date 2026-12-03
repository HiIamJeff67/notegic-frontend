import { Button } from "@packages/components/shadcn/button";
import {
  Background,
  Controls,
  type Edge,
  type EdgeMouseHandler,
  MiniMap,
  type OnConnect,
  type OnEdgesChange,
  type OnInit,
  type OnNodesChange,
  Panel,
  ReactFlow,
  useStore,
} from "@xyflow/react";
import { Map as MapIcon, X } from "lucide-react";
import { useScreen } from "@packages/hooks/useScreen";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { RoutineTaskGraphNode as RoutineTaskGraphNodeType } from "@packages/components/hooks/providers/RoutineTaskDependencyGraphDraftProvider";
import RoutineTaskGraphNode from "@/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskGraphNode";

interface RoutineTaskDependencyGraphCanvasProps {
  colorMode: "dark" | "light";
  edges: Edge[];
  isMiniMapVisible: boolean;
  nodes: RoutineTaskGraphNodeType[];
  isInteractive: boolean;
  onInteractiveChange: (interactive: boolean) => void;
  onInit?: OnInit<RoutineTaskGraphNodeType, Edge>;
  onConnect: OnConnect;
  onEdgeClick: EdgeMouseHandler;
  onEdgesChange: OnEdgesChange<Edge>;
  onMiniMapVisibilityChange: (visible: boolean) => void;
  onNodesChange: OnNodesChange<RoutineTaskGraphNodeType>;
  onPaneClick: () => void;
}

interface RoutineTaskDependencyMiniMapProps {
  fallbackAspectRatio: number;
  isInteractive: boolean;
  onMiniMapVisibilityChange: (visible: boolean) => void;
}

const nodeTypes = { routineTask: RoutineTaskGraphNode };

const RoutineTaskDependencyMiniMap = ({
  fallbackAspectRatio,
  isInteractive,
  onMiniMapVisibilityChange,
}: RoutineTaskDependencyMiniMapProps) => {
  const { t } = useTranslation();
  const flowWidth = useStore(state => state.width);
  const flowHeight = useStore(state => state.height);
  const flowAspectRatio =
    flowWidth > 0 && flowHeight > 0
      ? flowWidth / flowHeight
      : fallbackAspectRatio;
  const maxMiniMapWidth = 280;
  const maxMiniMapHeight = 180;
  const miniMapWidth = Math.min(
    maxMiniMapWidth,
    maxMiniMapHeight * flowAspectRatio
  );
  const miniMapHeight = miniMapWidth / flowAspectRatio;

  return (
    <Panel position="bottom-right">
      <div className="relative">
        <MiniMap
          pannable={isInteractive}
          zoomable={isInteractive}
          bgColor="var(--inset)"
          maskColor="var(--inset)"
          offsetScale={0}
          className="!static !m-0 overflow-hidden rounded-[var(--radius)] border border-foreground/30 !bg-inset"
          style={{
            width: miniMapWidth,
            height: miniMapHeight,
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1 left-1 z-10 size-6 rounded-sm p-0 text-muted-foreground !shadow-none !bg-transparent hover:!bg-transparent hover:!text-foreground focus-visible:!bg-transparent focus-visible:!text-foreground [&_svg]:size-3.5"
          onClick={() => onMiniMapVisibilityChange(false)}
          aria-label={t("common.close")}
          title={t("common.close")}
        >
          <X />
        </Button>
      </div>
    </Panel>
  );
};

const RoutineTaskDependencyGraphCanvas = ({
  colorMode,
  edges,
  isMiniMapVisible,
  nodes,
  isInteractive,
  onInteractiveChange,
  onInit,
  onConnect,
  onEdgeClick,
  onEdgesChange,
  onMiniMapVisibilityChange,
  onNodesChange,
  onPaneClick,
}: RoutineTaskDependencyGraphCanvasProps) => {
  const { t } = useTranslation();
  const screenManager = useScreen();
  const fallbackAspectRatio =
    screenManager.width > 0 && screenManager.height > 0
      ? screenManager.width / screenManager.height
      : 16 / 9;

  return (
    <ReactFlow<RoutineTaskGraphNodeType, Edge>
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onInit={onInit}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onEdgeClick={onEdgeClick}
      onPaneClick={onPaneClick}
      nodesDraggable={isInteractive}
      nodesConnectable={isInteractive}
      elementsSelectable={isInteractive}
      panOnDrag={isInteractive}
      panActivationKeyCode={isInteractive ? "Space" : null}
      zoomOnScroll={isInteractive}
      zoomOnPinch={isInteractive}
      zoomOnDoubleClick={isInteractive}
      zoomActivationKeyCode={isInteractive ? undefined : null}
      autoPanOnNodeFocus={isInteractive}
      onKeyDownCapture={event => {
        if (
          event.key !== "Enter" ||
          event.repeat ||
          !(event.target instanceof HTMLElement) ||
          !event.target.matches(".react-flow__node, [data-node-kind]")
        )
          return;

        const card = event.target.matches("[data-node-kind]")
          ? event.target
          : event.target.querySelector<HTMLElement>("[data-node-kind]");
        if (!card) return;

        event.preventDefault();
        event.stopPropagation();
        const bounds = card.getBoundingClientRect();
        // Reuse the node's native context-menu trigger for keyboard entry.
        card.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: bounds.left + bounds.width / 2,
            clientY: bounds.top + bounds.height / 2,
          })
        );
      }}
      fitView
      colorMode={colorMode}
      proOptions={{ hideAttribution: true }}
    >
      <Background />
      <Controls
        className="overflow-hidden rounded-[var(--radius)] border border-foreground/30 !bg-inset"
        onInteractiveChange={onInteractiveChange}
        showZoom={isInteractive}
        showFitView={isInteractive}
      />
      {isMiniMapVisible && (
        <RoutineTaskDependencyMiniMap
          fallbackAspectRatio={fallbackAspectRatio}
          isInteractive={isInteractive}
          onMiniMapVisibilityChange={onMiniMapVisibilityChange}
        />
      )}
      {!isMiniMapVisible && (
        <Panel position="bottom-right">
          <div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-md border border-foreground/30 bg-inset text-muted-foreground !shadow-none hover:bg-inset hover:text-foreground focus-visible:bg-inset focus-visible:text-foreground [&_svg]:size-3.5"
              onClick={() => onMiniMapVisibilityChange(true)}
              aria-label={t("workspace.viewer.overview")}
              title={t("workspace.viewer.overview")}
            >
              <MapIcon />
            </Button>
          </div>
        </Panel>
      )}
    </ReactFlow>
  );
};

export default RoutineTaskDependencyGraphCanvas;
