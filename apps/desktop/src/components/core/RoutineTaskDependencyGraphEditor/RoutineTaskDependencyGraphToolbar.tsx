import { Button } from "@packages/components/shadcn/button";
import FunctionBar from "@packages/components/commons/FunctionBar/FunctionBar";
import { Separator } from "@packages/components/shadcn/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/components/shadcn/dropdown-menu";
import { Spinner } from "@packages/components/shadcn/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import {
  Download,
  Info,
  Plus,
  Power,
  PowerOff,
  SaveIcon,
  Workflow,
} from "lucide-react";
import {
  RoutineTaskActionIcon,
  RoutineTaskStartIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { ReactNode } from "react";

interface RoutineTaskDependencyGraphToolbarProps {
  details?: ReactNode;
  isAddMenuOpen: boolean;
  isActive: boolean;
  isUpdatingRoutine: boolean;
  onActiveChange: (active: boolean) => void;
  isSaving: boolean;
  canEdit?: boolean;
  isSavingLayout: boolean;
  canSave: boolean;
  onSave: () => void;
  canRealign: boolean;
  onRealign: () => void;
  onAddMenuOpenChange: (open: boolean) => void;
  onOpenCreateRoutineTaskDialog: () => void;
  onAddStartingNode: () => void;
  canAddStartingNode: boolean;
  onExport: () => void;
}

const RoutineTaskDependencyGraphToolbar = ({
  details,
  isAddMenuOpen,
  isActive,
  isUpdatingRoutine,
  onActiveChange,
  isSaving,
  canEdit = true,
  isSavingLayout,
  canSave,
  onSave,
  canRealign,
  onRealign,
  onAddMenuOpenChange,
  onOpenCreateRoutineTaskDialog,
  onAddStartingNode,
  canAddStartingNode,
  onExport,
}: RoutineTaskDependencyGraphToolbarProps) => {
  const { t } = useTranslation();

  return (
    <FunctionBar
      start={
        <>
          <div className="flex shrink-0 items-center">
            <DropdownMenu
              open={isAddMenuOpen}
              onOpenChange={onAddMenuOpenChange}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="bar"
                      size="bar"
                      aria-label={t("workspace.fields.create")}
                      disabled={isSaving || !canEdit}
                    >
                      <Plus />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {t("workspace.fields.create")}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="start" side="bottom">
                <DropdownMenuItem
                  disabled={!canAddStartingNode}
                  onSelect={onAddStartingNode}
                >
                  <RoutineTaskStartIcon />
                  {t("workspace.fields.startingNode")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onOpenCreateRoutineTaskDialog}>
                  <RoutineTaskActionIcon />
                  {t("workspace.fields.action")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="bar"
                  size="bar"
                  disabled={!canRealign}
                  onClick={onRealign}
                  aria-label={t("workspace.graph.realign")}
                >
                  <Workflow />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.graph.realign")}
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="bar"
                  size="bar"
                  disabled={!canSave || isSaving}
                  onClick={onSave}
                  aria-label={
                    isSavingLayout
                      ? t("workspace.fields.saving")
                      : t("common.save")
                  }
                  aria-busy={isSavingLayout}
                >
                  {isSavingLayout ? (
                    <Spinner aria-label={t("workspace.fields.saving")} />
                  ) : (
                    <SaveIcon />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {isSavingLayout
                  ? t("workspace.fields.saving")
                  : t("common.save")}
              </TooltipContent>
            </Tooltip>
          </div>
        </>
      }
      end={
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="bar"
                size="bar"
                disabled={isSaving || isUpdatingRoutine || !canEdit}
                aria-label={t("workspace.fields.active")}
                aria-pressed={isActive}
                aria-busy={isUpdatingRoutine}
                onClick={() => onActiveChange(!isActive)}
              >
                {isUpdatingRoutine ? (
                  <Spinner />
                ) : isActive ? (
                  <Power />
                ) : (
                  <PowerOff />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {isActive
                ? t("workspace.menu.pause")
                : t("workspace.menu.resume")}
            </TooltipContent>
          </Tooltip>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="bar"
                size="bar"
                onClick={onExport}
                aria-label={t("workspace.viewer.export")}
              >
                <Download />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {t("workspace.viewer.export")}
            </TooltipContent>
          </Tooltip>
          {details ? (
            <>
              <Separator orientation="vertical" className="mx-1 h-4" />
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="bar"
                        size="bar"
                        aria-label={t("workspace.viewer.details")}
                      >
                        <Info />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {t("workspace.viewer.details")}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" side="bottom">
                  {details}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
        </>
      }
    />
  );
};

export default RoutineTaskDependencyGraphToolbar;
