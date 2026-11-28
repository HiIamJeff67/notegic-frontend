import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@packages/components/shadcn/context-menu";
import {
  HoverCardContent,
  HoverCardTrigger,
} from "@packages/components/shadcn/hover-card";
import {
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@packages/components/shadcn/sidebar";
import { tError } from "@packages/i18n/error";
import { routineTaskPurposeTKeys } from "@packages/i18n/tKeys/routineTaskPurpose.tKey";
import { routineTaskRecordStatusTKeys } from "@packages/i18n/tKeys/routineTaskRecordStatus.tKey";
import toast from "@packages/components/toast/toast";
import { Copy, HistoryIcon, SquarePen, Trash2 } from "lucide-react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useHardDeleteMyRoutineTaskById } from "@/api/hooks/routineTask.hook";
import HoverDetailCard from "@/components/commons/HoverDetailCard/HoverDetailCard";
import RoutineTaskStatusDot from "@packages/components/commons/RoutineTaskStatusDot/RoutineTaskStatusDot";
import SidebarHoverCard from "@/components/core/AppUtilitiesWrapper/SidebarHoverCard/SidebarHoverCard";
import { useMobile, useModal, useStationRoutine } from "@/hooks";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";

interface RoutineTaskMenuItemProps {
  routineTask: RoutineTaskNode;
}

const RoutineTaskMenuItem = ({ routineTask }: RoutineTaskMenuItemProps) => {
  const { t } = useTranslation();
  const isMobile = useMobile();
  const modalManager = useModal();
  const stationRoutineManager = useStationRoutine();
  const deleteRoutineTask = useHardDeleteMyRoutineTaskById();
  const executionStatus = routineTask.executionStatus;
  const displayedStatus = executionStatus
    ? t(routineTaskRecordStatusTKeys[executionStatus])
    : "—";

  return (
    <SidebarMenuSubItem>
      <ContextMenu>
        <SidebarHoverCard open={isMobile ? false : undefined}>
          <HoverCardTrigger asChild>
            <ContextMenuTrigger asChild>
              <SidebarMenuSubButton
                size="sm"
                isActive={
                  stationRoutineManager.selectedRoutineTaskId === routineTask.id
                }
                className="cursor-pointer select-none"
                onClick={() =>
                  stationRoutineManager.selectRoutineTask(routineTask.id)
                }
              >
                <RoutineTaskStatusDot status={executionStatus} />
                <span>{routineTask.title}</span>
              </SidebarMenuSubButton>
            </ContextMenuTrigger>
          </HoverCardTrigger>
          <HoverCardContent
            side="right"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="z-[90] w-72 rounded-sm p-3 text-xs"
          >
            <HoverDetailCard
              title={routineTask.title}
              subtitle={t("workspace.scope.routineTasks")}
              id={routineTask.id}
              rows={[
                {
                  field: t("workspace.table.status"),
                  value: displayedStatus,
                },
                {
                  field: t("workspace.table.purpose"),
                  value: `${t(routineTaskPurposeTKeys[routineTask.payload.purpose].action)} · ${t(routineTaskPurposeTKeys[routineTask.payload.purpose].target)}`,
                },
                {
                  field: t("workspace.fields.priority"),
                  value: routineTask.priority,
                },
                {
                  field: t("workspace.table.routineTasks"),
                  value: routineTask.previousRoutineTaskIds.length,
                },
              ]}
            />
          </HoverCardContent>
        </SidebarHoverCard>
        <ContextMenuContent className="min-w-36">
          <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
          <ContextMenuGroup>
            <ContextMenuItem
              onClick={() =>
                modalManager.open("RoutineTaskRecordDialog", {
                  routineTitle: routineTask.title,
                  routineTaskIds: [routineTask.id],
                })
              }
            >
              <HistoryIcon className="mr-2 size-4" />
              {t("workspace.menu.viewAllRecords")}
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                stationRoutineManager.selectRoutineTask(routineTask.id);
                stationRoutineManager.openInspector({
                  type: "routineTask",
                  id: routineTask.id,
                });
              }}
            >
              <SquarePen className="mr-2 size-4" />
              {t("workspace.menu.openInspector")}
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
          <ContextMenuGroup>
            <ContextMenuItem
              onClick={() => {
                void stationRoutineManager
                  .duplicateRoutineTask(routineTask.id)
                  .catch(error => toast.error(tError(error, t)));
              }}
            >
              <Copy className="mr-2 size-4" />
              {t("workspace.menu.duplicate")}
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuLabel>{t("workspace.menu.edit")}</ContextMenuLabel>
          <ContextMenuGroup>
            <ContextMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => {
                void deleteRoutineTask
                  .mutateAsync({
                    header: getClientRequestHeaders(navigator.userAgent),
                    body: { routineTaskId: routineTask.id },
                  })
                  .then(async response => {
                    if (response.success === false) {
                      toast.error(tError(response.exception, t));
                      return;
                    }
                    toast.success(
                      t("workspace.notifications.deleted", {
                        name: routineTask.title,
                      })
                    );
                    await stationRoutineManager.refresh();
                  })
                  .catch(error => toast.error(tError(error, t)));
              }}
            >
              <Trash2 className="mr-2 size-4" />
              {t("workspace.menu.delete")}
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
    </SidebarMenuSubItem>
  );
};

export default RoutineTaskMenuItem;
