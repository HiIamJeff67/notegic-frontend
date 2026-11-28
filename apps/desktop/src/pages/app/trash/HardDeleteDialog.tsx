import toast from "@packages/components/toast/toast";
import { tError } from "@packages/i18n/error";
import { useState } from "react";
import { useTranslation } from "@packages/hooks/useTranslation";
import { Button } from "@packages/components/shadcn/button";
import { Input } from "@packages/components/shadcn/input";
import { Spinner } from "@packages/components/shadcn/spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import type { TrashEntry } from "@/hooks/useTrashActions";

const HardDeleteDialog = ({
  entries,
  onClose,
  onDelete,
}: {
  entries: TrashEntry[];
  onClose: () => void;
  onDelete: () => Promise<boolean>;
}) => {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [deleting, setDeleting] = useState(false);
  const single = entries.length === 1;

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !deleting) onClose();
      }}
    >
      <DialogContent showCloseButton={!deleting}>
        <DialogHeader>
          <DialogTitle>
            {single
              ? t("workspace.trash.hardDeleteTitle")
              : t("workspace.trash.hardDeleteItemsTitle", {
                  count: entries.length,
                })}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription>
          {single
            ? t("workspace.trash.hardDeleteDescription", {
                name: entries[0]?.name ?? t("workspace.trash.untitled"),
              })
            : t("workspace.trash.hardDeleteItemsDescription", {
                count: entries.length,
              })}
        </DialogDescription>
        <Input
          placeholder={t("workspace.menu.typeDelete")}
          value={value}
          autoComplete="off"
          aria-label={t("workspace.menu.typeDelete")}
          disabled={deleting}
          onChange={event => setValue(event.target.value)}
          className={value === "DELETE" ? "" : "border-2 border-destructive/50"}
        />
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={onClose}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting || value !== "DELETE"}
            onClick={() => {
              setDeleting(true);
              void onDelete()
                .then(completed => {
                  if (completed) onClose();
                })
                .catch(error => toast.error(tError(error, t)))
                .finally(() => setDeleting(false));
            }}
          >
            {deleting ? <Spinner /> : null}
            {t("workspace.trash.hardDelete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default HardDeleteDialog;
