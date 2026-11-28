import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { Button } from "@packages/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import { Input } from "@packages/components/shadcn/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import type { UUID } from "crypto";
import { useTranslation } from "@packages/hooks/useTranslation";

export type ShelfCollaboratorPermission =
  | AccessControlPermission.Admin
  | AccessControlPermission.Write
  | AccessControlPermission.Read;

interface AddShelfCollaboratorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userPublicId: string;
  onUserPublicIdChange: (userPublicId: string) => void;
  permission: ShelfCollaboratorPermission;
  onPermissionChange: (permission: ShelfCollaboratorPermission) => void;
  permissionOptions: readonly ShelfCollaboratorPermission[];
  canManageSharing: boolean;
  currentUserPublicId?: UUID;
  isPending: boolean;
  onSubmit: () => void;
}

const AddShelfCollaboratorDialog = ({
  open,
  onOpenChange,
  userPublicId,
  onUserPublicIdChange,
  permission,
  onPermissionChange,
  permissionOptions,
  canManageSharing,
  currentUserPublicId,
  isPending,
  onSubmit,
}: AddShelfCollaboratorDialogProps) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="z-[170]" className="z-[180] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("workspace.dialogs.addCollaborator")}</DialogTitle>
          <DialogDescription>
            {t("workspace.dialogs.addCollaboratorDescription")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Input
            value={userPublicId}
            onChange={event => onUserPublicIdChange(event.target.value)}
            placeholder={t("workspace.dialogs.userPublicId")}
          />
          <Select
            value={permission}
            onValueChange={value =>
              onPermissionChange(value as ShelfCollaboratorPermission)
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[190]">
              {permissionOptions.map(value => (
                <SelectItem key={value} value={value}>
                  {value === AccessControlPermission.Admin
                    ? t("workspace.viewer.admin")
                    : value === AccessControlPermission.Write
                      ? t("workspace.viewer.write")
                      : t("workspace.viewer.read")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("workspace.widgets.cancel")}
          </Button>
          <Button
            disabled={
              !canManageSharing ||
              isPending ||
              !userPublicId.trim() ||
              userPublicId.trim() === currentUserPublicId
            }
            onClick={onSubmit}
          >
            {isPending
              ? t("workspace.dialogs.adding")
              : t("workspace.viewer.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AddShelfCollaboratorDialog;
