import { zodResolver } from "@hookform/resolvers/zod";
import { AllCountries, AllUserGenders } from "@packages/api/interfaces/enums";
import {
  type UserInfo,
  UserInfoSchema,
} from "@packages/api/interfaces/types/user.type";
import { UpdateMyInfoRequestSchema } from "@packages/api/interfaces/userInfo.interface";
import Image from "@packages/components/commons/Image/Image";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { useLoading } from "@packages/components/hooks/useLoading";
import AvatarIcon from "@packages/components/icons/AvatarIcon";
import { Button } from "@packages/components/shadcn/button";
import { Calendar } from "@packages/components/shadcn/calendar";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@packages/components/shadcn/form";
import { Input } from "@packages/components/shadcn/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@packages/components/shadcn/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { Textarea } from "@packages/components/shadcn/textarea";
import toast from "@packages/components/toast/toast";
import { useNetwork } from "@packages/hooks/useNetwork";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useGetMyInfo, useUpdateMyInfo } from "@/api/hooks/userInfo.hook";
import GridBackground from "@/components/backgrounds/GridBackground/GridBackground";
import { ArticleSettingItem } from "@/components/commons/Article/Article";
import CropImageDialog from "@/components/dialogs/ImageDialog/CropImageDialog";
import UploadImageDialog from "@/components/dialogs/ImageDialog/UploadImageDialog";
import ModifyImageHover from "@/components/hovers/ModifyImageHover/ModifyImageHover";
import SettingMenuItem from "@/components/menus/SettingMenu/SettingMenuItem";
import { useUser } from "@/hooks/useUser";

interface ProfileTabProps {
  layout?: "panel" | "page";
}

type ProfileImageField = "avatarURL" | "coverBackgroundURL";

const ProfileTab = memo(({ layout = "panel" }: ProfileTabProps) => {
  const loadingManager = useLoading();
  const { i18n, t } = useTranslation();
  const { isOnline } = useNetwork();
  const userManager = useUser();

  const userInfoQuery = useGetMyInfo(
    { header: getClientRequestHeaders(navigator.userAgent) },
    { enabled: isOnline }
  );
  const updateUserInfoMutator = useUpdateMyInfo();
  const userInfo = userManager.userInfo ?? userInfoQuery.data?.data ?? null;

  useEffect(() => {
    if (userInfoQuery.data?.data) {
      userManager.setUserInfo(userInfoQuery.data.data);
    }
  }, [userInfoQuery.data, userManager.setUserInfo]);

  const refreshUserInfo = useCallback(async () => {
    const result = await userInfoQuery.refetch();

    if (result.data) userManager.setUserInfo(result.data.data);
  }, [userInfoQuery.refetch, userManager.setUserInfo]);

  const [editingImageField, setEditingImageField] =
    useState<ProfileImageField | null>(null);
  const [uploadImageDialogOpen, setUploadImageDialogOpen] = useState(false);
  const [cropImageDialogOpen, setCropImageDialogOpen] = useState(false);
  const [coverBackgroundBlobURL, setCoverBackgroundBlobURL] = useState<
    string | null
  >(null);
  const [croppableImage, setCroppableImage] = useState<{
    field: ProfileImageField;
    url: string;
    revoke: () => void;
  } | null>(null);

  const clearCroppableImage = useCallback(() => {
    croppableImage?.revoke();
    setCroppableImage(null);
    setCropImageDialogOpen(false);
  }, [croppableImage]);

  const uploadProfileImage = useCallback(
    async (field: ProfileImageField, croppedBlob: Blob): Promise<void> => {
      const fileName =
        field === "avatarURL" ? "avatar.png" : "cover-background.png";
      const file = new File([croppedBlob], fileName, {
        type: croppedBlob.type || "image/png",
      });

      await updateUserInfoMutator.mutateAsync({
        header: getClientRequestHeaders(navigator.userAgent),
        body: {
          values: {},
          setNull: {},
          ...(field === "avatarURL"
            ? { avatarFile: file }
            : { coverBackgroundFile: file }),
        },
      });
      await refreshUserInfo();
      toast.success(t("settingsPage.account.messages.profileUpdated"));
    },
    [refreshUserInfo, updateUserInfoMutator]
  );

  const handleProfileImageUpload = useCallback(
    async (files: File[]): Promise<void> => {
      const file = files[0];

      if (!file || !editingImageField) return;

      clearCroppableImage();
      const url = URL.createObjectURL(file);
      setCroppableImage({
        field: editingImageField,
        url,
        revoke: () => URL.revokeObjectURL(url),
      });
      setCropImageDialogOpen(true);
    },
    [clearCroppableImage, editingImageField]
  );

  const handleProfileImageCropComplete = useCallback(
    async (croppedBlob: Blob): Promise<void> => {
      if (!croppableImage) return;

      try {
        await uploadProfileImage(croppableImage.field, croppedBlob);
        clearCroppableImage();
        setEditingImageField(null);
      } catch (error) {
        toast.error(tError(error, t));
      }
    },
    [clearCroppableImage, croppableImage, uploadProfileImage]
  );

  const userInfoForm: UseFormReturn<UserInfo> = useForm({
    resolver: zodResolver(
      UserInfoSchema.extend(
        UpdateMyInfoRequestSchema.shape.body.shape.values.shape
      )
    ),
    defaultValues: userInfo ?? undefined,
  }) as UseFormReturn<UserInfo>;

  useEffect(() => {
    if (userInfo) userInfoForm.reset(userInfo);
  }, [userInfo, userInfoForm]);

  // Radix Select clears a value that arrives after mount, so render the form
  // only after `reset` has loaded the profile.
  const formUpdatedAt = userInfoForm.watch("updatedAt");
  const {
    formState: { isDirty, isSubmitting },
  } = userInfoForm;

  const avatarURL = userInfoForm.watch("avatarURL");
  const coverBackgroundURL = userInfoForm.watch("coverBackgroundURL");

  useEffect(() => {
    if (!coverBackgroundURL) {
      setCoverBackgroundBlobURL(null);

      return;
    }

    let cancelled = false;
    let blobURL: string | null = null;

    void fetch(coverBackgroundURL, {
      cache: "no-store",
      mode: "cors",
      referrerPolicy: "no-referrer",
    })
      .then(response => {
        if (!response.ok) throw new Error("Cover background request failed.");

        return response.blob();
      })
      .then(blob => {
        if (cancelled) return;

        blobURL = URL.createObjectURL(blob);
        setCoverBackgroundBlobURL(blobURL);
      })
      .catch(() => {
        if (!cancelled) setCoverBackgroundBlobURL(null);
      });

    return () => {
      cancelled = true;

      if (blobURL) URL.revokeObjectURL(blobURL);
    };
  }, [coverBackgroundURL]);

  const avatarFallbackText =
    userManager.userData?.displayName || userManager.userData?.name || "U";

  const genderOptions = useMemo(
    () =>
      AllUserGenders.map(gender => (
        <SelectItem key={gender} value={gender}>
          {gender}
        </SelectItem>
      )),
    []
  );

  const countryOptions = useMemo(
    () => [
      <SelectItem
        key="NO_COUNTRY"
        value="NO_COUNTRY"
        className="text-muted-foreground"
      >
        {t("settingsPage.account.personal.countryUnset")}
      </SelectItem>,
      ...AllCountries.map(country => (
        <SelectItem key={country} value={country}>
          {country}
        </SelectItem>
      )),
    ],
    [t]
  );

  const handleUserInfoSubmit = useCallback(
    async (userInfo: UserInfo): Promise<void> =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          const userAgent = navigator.userAgent;
          await updateUserInfoMutator.mutateAsync({
            header: getClientRequestHeaders(userAgent),
            body: {
              values: {
                header: userInfo.header,
                introduction: userInfo.introduction,
                gender: userInfo.gender,
                country: userInfo.country,
                birthDate: userInfo.birthDate,
              },
              setNull: {
                avatarObjectKey: userInfo.avatarURL === null,
                coverBackgroundObjectKey: userInfo.coverBackgroundURL === null,
                header: userInfo.header === null,
                introduction: userInfo.introduction === null,
                gender: userInfo.gender === null,
                country: userInfo.country === null,
                birthDate: userInfo.birthDate === null,
              },
            },
          });

          await refreshUserInfo();
          toast.success(t("settingsPage.account.messages.profileUpdated"));
        } catch (error) {
          toast.error(tError(error, t));
        }
      }),
    [loadingManager, refreshUserInfo, updateUserInfoMutator]
  );

  if (!userInfo) {
    if (!isOnline) {
      return (
        <p className="text-sm text-muted-foreground">
          {t("workspace.pages.accountOffline")}
        </p>
      );
    }

    if (userInfoQuery.isError) {
      return (
        <div className="space-y-3" role="alert">
          <p className="text-sm text-destructive">
            {tError(userInfoQuery.error, t)}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void refreshUserInfo()}
          >
            {t("common.retry")}
          </Button>
        </div>
      );
    }

    return <LoadingCover />;
  }

  if (formUpdatedAt === undefined) return <LoadingCover />;

  return (
    <Form {...userInfoForm}>
      <form
        method="POST"
        onSubmit={userInfoForm.handleSubmit(handleUserInfoSubmit)}
        className={`w-full flex flex-col ${
          layout === "panel" ? "h-full overflow-hidden" : ""
        }`}
      >
        <div
          className={`flex w-full flex-col gap-6 ${
            layout === "panel"
              ? "h-full overflow-y-scroll bg-muted [scrollbar-color:var(--muted-foreground)_var(--secondary)]!"
              : ""
          }`}
        >
          <div className="group relative min-h-[180px] w-full">
            <div className="absolute inset-0 overflow-hidden rounded-[2px] border border-sidebar-border">
              {coverBackgroundBlobURL ? (
                <div className="pointer-events-none absolute inset-0">
                  <Image
                    src={coverBackgroundBlobURL}
                    alt=""
                    aria-hidden="true"
                    loading="eager"
                    className="size-full object-cover"
                  />
                </div>
              ) : (
                <div className="pointer-events-none absolute inset-0">
                  <GridBackground />
                </div>
              )}
              <ModifyImageHover
                className="absolute inset-0 bg-black/30"
                onClick={() => {
                  setEditingImageField("coverBackgroundURL");
                  setUploadImageDialogOpen(true);
                }}
                hoverText={t("settingsPage.account.personal.changeCover")}
              />
            </div>
            <div className="absolute right-8 bottom-[-64px] z-10 flex size-32 items-center justify-center overflow-hidden rounded-full border-4 border-border bg-background shadow-lg">
              <AvatarIcon
                avatarURL={avatarURL}
                alt={t("settingsPage.account.personal.avatar")}
                fallbackText={avatarFallbackText}
                size={128}
              />
              <button
                type="button"
                className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition enabled:cursor-pointer enabled:hover:opacity-100 focus-visible:opacity-100"
                onClick={() => {
                  setEditingImageField("avatarURL");
                  setUploadImageDialogOpen(true);
                }}
              >
                <span className="text-center text-sm font-semibold text-white select-none">
                  {t("settingsPage.account.personal.changeAvatar")}
                </span>
              </button>
            </div>
            <div style={{ height: 120 }} />
          </div>

          <UploadImageDialog
            open={isOnline && uploadImageDialogOpen}
            onOpenChange={open => {
              setUploadImageDialogOpen(open);

              if (!open && croppableImage === null) {
                setEditingImageField(null);
              }
            }}
            maxCount={1}
            title={
              editingImageField === "avatarURL"
                ? t("settingsPage.account.personal.changeAvatarTitle")
                : t("settingsPage.account.personal.changeCoverTitle")
            }
            onUpload={handleProfileImageUpload}
            onCancel={() => {
              setUploadImageDialogOpen(false);
              setEditingImageField(null);
            }}
            removable
            onRemove={() => {
              if (editingImageField) {
                userInfoForm.setValue(editingImageField, null, {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              }

              setEditingImageField(null);
            }}
          />
          {croppableImage !== null && (
            <CropImageDialog
              open={isOnline && cropImageDialogOpen}
              onOpenChange={open => {
                setCropImageDialogOpen(open);

                if (!open) {
                  clearCroppableImage();
                  setEditingImageField(null);
                }
              }}
              imageURL={croppableImage.url}
              aspectRatio={croppableImage.field === "avatarURL" ? 1 : 3}
              borderRadius={
                croppableImage.field === "avatarURL" ? "50%" : undefined
              }
              onComplete={handleProfileImageCropComplete}
              onCancel={() => {
                clearCroppableImage();
                setEditingImageField(null);
              }}
            />
          )}

          <div
            className={`flex flex-col ${
              layout === "panel"
                ? "h-full gap-6 bg-muted px-8 pt-12 pb-8"
                : "mt-6 gap-0"
            }`}
          >
            <FormField
              control={userInfoForm.control}
              name="header"
              render={({ field }) => (
                <FormItem>
                  <ArticleSettingItem
                    title={
                      <FormLabel>
                        {t("settingsPage.account.personal.headline")}
                      </FormLabel>
                    }
                    layout="stacked"
                  >
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </ArticleSettingItem>
                </FormItem>
              )}
            />

            <FormField
              control={userInfoForm.control}
              name="introduction"
              render={({ field }) => (
                <FormItem>
                  <ArticleSettingItem
                    title={
                      <FormLabel>
                        {t("settingsPage.account.personal.introduction")}
                      </FormLabel>
                    }
                    layout="stacked"
                  >
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ""}
                        className="text-base"
                      />
                    </FormControl>
                    <FormMessage />
                  </ArticleSettingItem>
                </FormItem>
              )}
            />

            <FormField
              control={userInfoForm.control}
              name="gender"
              render={({ field }) => (
                <FormItem>
                  <SettingMenuItem
                    layout={layout}
                    title={t("settingsPage.account.personal.gender")}
                  >
                    <FormControl>
                      <Select
                        disabled={!isOnline}
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger>
                          <SelectValue
                            placeholder={t(
                              "settingsPage.account.personal.selectGender"
                            )}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>
                              {t("settingsPage.account.personal.gender")}
                            </SelectLabel>
                            <SelectSeparator />
                            {genderOptions}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FormControl>
                  </SettingMenuItem>
                  <FormMessage className="ml-[200px] mt-1" />
                </FormItem>
              )}
            />

            <FormField
              control={userInfoForm.control}
              name="country"
              render={({ field }) => (
                <FormItem>
                  <SettingMenuItem
                    layout={layout}
                    title={t("settingsPage.account.personal.country")}
                  >
                    <FormControl>
                      <Select
                        disabled={!isOnline}
                        value={field.value || ""}
                        onValueChange={value => {
                          if (value === "NO_COUNTRY") {
                            field.onChange(null);
                          } else {
                            field.onChange(value);
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue
                            placeholder={t(
                              "settingsPage.account.personal.countryUnset"
                            )}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>
                              {t("settingsPage.account.personal.country")}
                            </SelectLabel>
                            <SelectSeparator />
                            {countryOptions}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FormControl>
                  </SettingMenuItem>
                  <FormMessage className="ml-[200px] mt-1" />
                </FormItem>
              )}
            />

            <FormField
              control={userInfoForm.control}
              name="birthDate"
              render={({ field }) => (
                <FormItem>
                  <SettingMenuItem
                    layout={layout}
                    title={t("settingsPage.account.personal.birthDate")}
                  >
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-44 justify-start text-left font-normal"
                        >
                          <CalendarIcon className="size-4" />
                          {field.value
                            ? format(
                                typeof field.value === "string"
                                  ? new Date(field.value)
                                  : field.value,
                                "yyyy-MM-dd"
                              )
                            : t("settingsPage.account.personal.birthDateUnset")}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={
                            typeof field.value === "string"
                              ? new Date(field.value)
                              : field.value
                          }
                          onSelect={date => {
                            if (date) field.onChange(date);
                          }}
                          disabled={date =>
                            !isOnline ||
                            date > new Date() ||
                            date < new Date("1900-01-01")
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </SettingMenuItem>
                  <FormMessage className="ml-[200px] mt-1" />
                </FormItem>
              )}
            />

            <FormField
              control={userInfoForm.control}
              name="updatedAt"
              render={({ field }) => (
                <FormItem>
                  <SettingMenuItem
                    layout={layout}
                    title={t("settingsPage.account.personal.lastUpdated")}
                    description={
                      !userManager.userInfo
                        ? "—"
                        : field.value instanceof Date
                          ? field.value.toLocaleString(i18n.resolvedLanguage)
                          : field.value
                    }
                    hideSeparator
                  >
                    <></>
                  </SettingMenuItem>
                </FormItem>
              )}
            />

            <div
              className={`flex justify-start gap-4 pt-6 ${
                layout === "panel" ? "border-t border-border/50" : ""
              }`}
            >
              <Button
                variant="default"
                type="submit"
                className="max-w-2/5"
                disabled={!isDirty || isSubmitting}
              >
                {t("common.save")}
              </Button>
              <Button
                variant="destructive"
                type="button"
                className="max-w-2/5"
                disabled={!isDirty || isSubmitting}
                onClick={() => userInfoForm.reset()}
              >
                {t("workspace.fields.reset")}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
});

export default ProfileTab;
