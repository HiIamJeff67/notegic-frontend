import {
  dashboardHeaderBackgroundImageNoneId,
  dashboardHeaderBackgroundImageOptions,
} from "@assets/backgrounds";
import Closeable from "@packages/components/commons/Closeable/Closeable";
import Image from "@packages/components/commons/Image/Image";
import { Button } from "@packages/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import { tError } from "@packages/i18n/error";
import toast from "@packages/components/toast/toast";
import type { UUID } from "crypto";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useRegisterLoadingDependencies } from "@packages/components/hooks/useLoading";
import { useBackgroundImages } from "@packages/hooks/useBackgroundImages";
import { useTranslation } from "@packages/hooks/useTranslation";
import { ModalProps } from "@/providers/ModalProvider";
import GridBackground from "@/components/backgrounds/GridBackground/GridBackground";
import CropImageDialog from "@/components/dialogs/ImageDialog/CropImageDialog";
import UploadImageDialog from "@/components/dialogs/ImageDialog/UploadImageDialog";

interface SelectBackgroundImageDialogProps extends ModalProps {
  cropperAspectRatio: number;
}

const SelectBackgroundImageDialog = ({
  isOpen,
  onClose,
  cropperAspectRatio,
}: SelectBackgroundImageDialogProps) => {
  const { t } = useTranslation();

  const backgroundImagesManager = useBackgroundImages();

  const thumbnails = backgroundImagesManager.thumbnails?.contents || [];

  const [selectedBackgroundImageId, setSelectedBackgroundImageId] = useState<
    string | null
  >(null);
  const [croppedBackgroundImagePack, setCroppedBackgroundImagePack] = useState<{
    url: string;
    revoke: () => void;
  } | null>(null);
  const [uploadImageDialogOpen, setUploadImageDialogOpen] =
    useState<boolean>(false);
  const [cropImageDialogOpen, setCropImageDialogOpen] =
    useState<boolean>(false);

  const [isCropImageCompleting, startCompletingCropImageTransition] =
    useTransition();
  const [isCropImageSelecting, startSelectingCropImageTransition] =
    useTransition();

  useRegisterLoadingDependencies(isCropImageCompleting, isCropImageSelecting);

  useEffect(() => {
    const currentId =
      backgroundImagesManager.currentBackgroundImage?.id ?? null;

    if (currentId && thumbnails.some(thumb => thumb.id === currentId)) {
      setSelectedBackgroundImageId(currentId);

      return;
    }

    if (backgroundImagesManager.currentBackgroundImage === null) {
      setSelectedBackgroundImageId(
        backgroundImagesManager.defaultBackgroundImageId
      );

      return;
    }

    if (selectedBackgroundImageId === null) {
      setSelectedBackgroundImageId(
        thumbnails[thumbnails.length - 1]?.id ??
          backgroundImagesManager.defaultBackgroundImageId
      );
    }
  }, [
    backgroundImagesManager.currentBackgroundImage?.id,
    backgroundImagesManager.defaultBackgroundImageId,
    thumbnails,
    selectedBackgroundImageId,
  ]);

  const handleCropImageOnComplete = useCallback(
    async (croppedBlob: Blob) =>
      startCompletingCropImageTransition(async () => {
        try {
          if (croppedBackgroundImagePack === null) {
            throw new Error("failed to crop null image");
          }

          const croppedFile = new File(
            [croppedBlob],
            `cropped-image-${Date.now()}.png`,
            {
              type: "image/png",
            }
          );
          await backgroundImagesManager.setCurrentBackgroundImageByFile(
            croppedFile
          );
          URL.revokeObjectURL(croppedBackgroundImagePack.url);
          setCroppedBackgroundImagePack(null);
          setCropImageDialogOpen(false);
        } catch (error) {
          toast.error(tError(error, t));
        }
      }),
    [croppedBackgroundImagePack, backgroundImagesManager]
  );

  const handleCropImageOnSelect = useCallback(
    () =>
      startSelectingCropImageTransition(async () => {
        try {
          if (!selectedBackgroundImageId) return;

          const imagePack = await backgroundImagesManager.getFullImageURL(
            selectedBackgroundImageId as UUID
          );
          setCroppedBackgroundImagePack(imagePack);
          setCropImageDialogOpen(true);
        } catch (error) {
          toast.error(tError(error, t));
        }
      }),
    [selectedBackgroundImageId, backgroundImagesManager]
  );

  const handleBackgroundOnSelect = useCallback(
    async (id: string) => {
      setSelectedBackgroundImageId(id);

      try {
        if (
          id === dashboardHeaderBackgroundImageNoneId ||
          id.startsWith("default-")
        ) {
          backgroundImagesManager.setDefaultBackgroundImageById(id);
          await backgroundImagesManager.setCurrentBackgroundImageByFile(null);
        } else {
          await backgroundImagesManager.setCurrentBackgroundImageById(
            id as UUID
          );
        }
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [backgroundImagesManager]
  );

  const handleThumbnailOnRemove = useCallback(
    async (id: string) => {
      try {
        const remainingIds = thumbnails
          .filter(thumb => thumb.id !== id)
          .map(thumb => thumb.id);

        const fallbackId =
          remainingIds.length > 0
            ? remainingIds[remainingIds.length - 1]
            : backgroundImagesManager.defaultBackgroundImageId;

        await backgroundImagesManager.remove([id as UUID]);
        setSelectedBackgroundImageId(fallbackId);

        if (
          fallbackId === dashboardHeaderBackgroundImageNoneId ||
          fallbackId.startsWith("default-")
        ) {
          backgroundImagesManager.setDefaultBackgroundImageById(fallbackId);
          await backgroundImagesManager.setCurrentBackgroundImageByFile(null);
        } else {
          await backgroundImagesManager.setCurrentBackgroundImageById(
            fallbackId as UUID
          );
        }
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [backgroundImagesManager, thumbnails]
  );

  return (
    <Dialog
      open={isOpen}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="
          w-[95vw] 
          max-w-md 
          md:max-w-2xl 
          lg:max-w-3xl 
          max-h-[90dvh] overflow-hidden bg-card shadow-xl rounded-xl p-6 flex flex-col items-center gap-4
        "
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {t("workspace.dialogs.selectBackgroundImages")}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription className="shrink-0 px-4">
          {t("workspace.dialogs.selectBackgroundDescription")}
        </DialogDescription>
        <UploadImageDialog
          open={uploadImageDialogOpen}
          onOpenChange={setUploadImageDialogOpen}
          title={t("workspace.dialogs.uploadBackgroundImages")}
          onUpload={async (files: File[]) => {
            const uploadedIds = await backgroundImagesManager.upload(files);

            if (uploadedIds.length > 0) {
              const lastUploadedId = uploadedIds[uploadedIds.length - 1];
              setSelectedBackgroundImageId(lastUploadedId);
              await backgroundImagesManager.setCurrentBackgroundImageById(
                lastUploadedId
              );
            }
          }}
          onCancel={() => setUploadImageDialogOpen(false)}
        />
        {croppedBackgroundImagePack !== null && (
          <CropImageDialog
            open={cropImageDialogOpen}
            onOpenChange={setCropImageDialogOpen}
            imageURL={croppedBackgroundImagePack.url}
            aspectRatio={cropperAspectRatio}
            onComplete={handleCropImageOnComplete}
            onCancel={() => {
              croppedBackgroundImagePack.revoke();
              setCroppedBackgroundImagePack(null);
              setCropImageDialogOpen(false);
            }}
          />
        )}

        <div className="min-h-0 w-full flex-1 grid auto-rows-max grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 overflow-y-auto p-2">
          {[
            {
              id: dashboardHeaderBackgroundImageNoneId,
              thumbnailURL: null,
              isDefault: true,
              isNone: true,
            },
            ...dashboardHeaderBackgroundImageOptions.map(image => ({
              id: image.id,
              thumbnailURL: image.src,
              isDefault: true,
              isNone: false,
            })),
            ...thumbnails.map(thumb => ({
              id: thumb.id,
              thumbnailURL: thumb.thumbnailURL,
              isDefault: false,
              isNone: false,
            })),
          ].map(image => (
            <div
              key={image.id}
              onClick={() => void handleBackgroundOnSelect(image.id)}
              className={`
                    relative aspect-video min-w-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all
                    ${
                      selectedBackgroundImageId === image.id
                        ? "border-primary shadow-lg"
                        : "border-transparent hover:border-foreground/50"
                    }
                    `}
            >
              {image.isNone ? (
                <GridBackground className="flex items-center justify-center">
                  <span className="rounded bg-background/75 px-2 py-1 text-xs text-foreground">
                    {t("common.delete")}
                  </span>
                </GridBackground>
              ) : image.isDefault ? (
                image.thumbnailURL && (
                  <Image
                    src={image.thumbnailURL}
                    alt={t("workspace.dialogs.backgroundThumbnail")}
                    className="w-full h-full object-cover"
                  />
                )
              ) : (
                <Closeable
                  onClose={() => void handleThumbnailOnRemove(image.id)}
                  hasParent
                  className="z-10"
                >
                  {image.thumbnailURL && (
                    <Image
                      src={image.thumbnailURL}
                      alt={t("workspace.dialogs.backgroundThumbnail")}
                      className="w-full h-full object-cover"
                    />
                  )}
                </Closeable>
              )}
            </div>
          ))}
        </div>
        <div className="w-full shrink-0 flex justify-end gap-2">
          <Button
            variant="secondary"
            className="w-20"
            disabled={
              selectedBackgroundImageId === null ||
              selectedBackgroundImageId ===
                dashboardHeaderBackgroundImageNoneId ||
              selectedBackgroundImageId.startsWith("default-")
            }
            onClick={handleCropImageOnSelect}
          >
            {t("workspace.dialogs.crop")}
          </Button>
          <Button
            variant="secondary"
            className="w-20"
            onClick={() => setUploadImageDialogOpen(true)}
          >
            {t("workspace.dialogs.upload")}
          </Button>
          <Button
            variant="default"
            className="w-20"
            disabled={selectedBackgroundImageId === null}
            onClick={() => onClose()}
          >
            {t("workspace.dialogs.confirm")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SelectBackgroundImageDialog;
