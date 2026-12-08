import { useHardDeleteMyRoutineTaskById } from "@packages/api/hooks/routineTask.hook";
import { defaultClient } from "@packages/api/local/client";
import RoutineTaskStatusDot from "@packages/components/commons/RoutineTaskStatusDot/RoutineTaskStatusDot";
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
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@packages/components/shadcn/sidebar";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";
import { Copy, HistoryIcon, SquarePen, Trash2 } from "lucide-react";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useModal } from "@/hooks/useModal";
import { useStationRoutine } from "@/hooks/useStationRoutine";

const RoutineTaskMenuItem = ({
  routineTask,
}: {
  routineTask: RoutineTaskNode;
}) => {
  const { t } = useTranslation();
  const modal = useModal();
  const stationRoutine = useStationRoutine();
  const desktopSession = useDesktopSession();
  const deleteRoutineTask = useHardDeleteMyRoutineTaskById(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? ""
  );
  const executionStatus = routineTask.executionStatus;

  return (
    <SidebarMenuSubItem>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <SidebarMenuSubButton
            size="sm"
            isActive={stationRoutine.selectedRoutineTaskId === routineTask.id}
            className="cursor-pointer select-none"
            onClick={() => stationRoutine.selectRoutineTask(routineTask.id)}
          >
            <RoutineTaskStatusDot status={executionStatus} />
            <span className="min-w-0 truncate">{routineTask.title}</span>
          </SidebarMenuSubButton>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-36">
          <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
          <ContextMenuGroup>
            <ContextMenuItem
              onSelect={() =>
                modal.open("RoutineTaskRecordDialog", {
                  routineTitle: routineTask.title,
                  routineTaskIds: [routineTask.id],
                })
              }
            >
              <HistoryIcon className="mr-2 size-4" />
              {t("workspace.menu.viewAllRecords")}
            </ContextMenuItem>
            <ContextMenuItem
              onSelect={() => {
                stationRoutine.selectRoutineTask(routineTask.id);
                stationRoutine.openInspector({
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
              onSelect={() => {
                void stationRoutine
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
              onSelect={() => {
                void deleteRoutineTask
                  .mutateAsync({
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
                    await stationRoutine.refresh();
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
