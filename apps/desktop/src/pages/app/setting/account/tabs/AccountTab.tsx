import { zodResolver } from "@hookform/resolvers/zod";
import { AllUserStatus } from "@packages/api/interfaces/enums";
import { User, UserSchema } from "@packages/api/interfaces/types/user.type";
import { UpdateMeRequestSchema } from "@packages/api/interfaces/user.interface";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { useLoading } from "@packages/components/hooks/useLoading";
import { Button } from "@packages/components/shadcn/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@packages/components/shadcn/form";
import { Input } from "@packages/components/shadcn/input";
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
import toast from "@packages/components/toast/toast";
import { useNetwork } from "@packages/hooks/useNetwork";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { memo, useCallback, useEffect, useMemo } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useUpdateMe } from "@/api/hooks/user.hook";
import SettingMenuItem from "@/components/menus/SettingMenu/SettingMenuItem";
import { useUser } from "@/hooks/useUser";

interface AccountTabProps {
  layout?: "panel" | "page";
}

const AccountTab = memo(({ layout = "panel" }: AccountTabProps) => {
  const loadingManager = useLoading();
  const { i18n, t } = useTranslation();
  const { isOnline } = useNetwork();
  const userManager = useUser();
  const updateMeMutator = useUpdateMe();

  const user: User | null = useMemo(() => {
    if (!userManager.userData) return null;

    return {
      publicId: userManager.userData.publicId,
      name: userManager.userData.name,
      displayName: userManager.userData.displayName,
      email: userManager.userData.email,
      role: userManager.userData.role,
      plan: userManager.userData.plan,
      status: userManager.userData.status,
      updatedAt: userManager.userData.updatedAt,
      createdAt: userManager.userData.createdAt,
    };
  }, [userManager.userData]);

  const userForm: UseFormReturn<User> = useForm({
    resolver: zodResolver(
      UserSchema.extend(
        UpdateMeRequestSchema.shape.body.shape.values.required().shape
      )
    ),
    defaultValues: user ?? undefined,
  }) as UseFormReturn<User>;

  useEffect(() => {
    if (user) userForm.reset(user);
  }, [user, userForm]);

  // Radix Select clears a value that arrives after mount, so render the form
  // only after `reset` has loaded this user.
  const formPublicId = userForm.watch("publicId");
  const {
    formState: { dirtyFields, isSubmitting },
  } = userForm;
  const isDirty = Boolean(dirtyFields.displayName || dirtyFields.status);

  const statusOptions = useMemo(
    () =>
      AllUserStatus.map(status => (
        <SelectItem key={status} value={status}>
          {t(`settingsPage.account.statuses.${status}`)}
        </SelectItem>
      )),
    [t]
  );

  const handleUserSubmit = useCallback(
    async (user: User) =>
      await loadingManager.startAsyncTransactionLoading(async () => {
        try {
          const userAgent = navigator.userAgent;
          await updateMeMutator.mutateAsync({
            header: getClientRequestHeaders(userAgent),
            body: {
              values: {
                displayName: user.displayName,
                status: user.status,
              },
              setNull: {
                displayName: user.displayName === null,
                status: user.status === null,
              },
            },
          });

          await userManager.fetchUserData();

          toast.success(t("settingsPage.account.messages.accountUpdated"));
        } catch (error) {
          toast.error(tError(error, t));
        }
      }),
    [loadingManager, userManager, updateMeMutator]
  );

  if (!user) {
    return isOnline ? (
      <LoadingCover />
    ) : (
      <p className="text-sm text-muted-foreground">
        {t("workspace.pages.accountOffline")}
      </p>
    );
  }

  if (formPublicId !== user.publicId) return <LoadingCover />;

  return (
    <Form {...userForm}>
      <form
        className={`w-full flex flex-col ${
          layout === "panel" ? "h-full overflow-hidden" : ""
        }`}
        method="POST"
        onSubmit={userForm.handleSubmit(handleUserSubmit)}
      >
        <div
          className={`flex flex-col ${
            layout === "panel"
              ? "min-h-full gap-6 overflow-y-scroll bg-muted px-8 pt-12 pb-8 ![scrollbar-color:var(--muted-foreground)_var(--secondary)]"
              : "gap-0"
          }`}
        >
          <FormField
            control={userForm.control}
            name="publicId"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.publicId")}
                  description={field.value}
                >
                  <></>
                </SettingMenuItem>
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.accountName")}
                  description={field.value}
                >
                  <></>
                </SettingMenuItem>
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="displayName"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.displayName")}
                >
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value ?? ""}
                      placeholder={t(
                        "settingsPage.account.fields.setDisplayName"
                      )}
                      className="w-[200px]"
                    />
                  </FormControl>
                </SettingMenuItem>
                <FormMessage className="ml-[200px] mt-1" />
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.email")}
                  description={field.value}
                >
                  <></>
                </SettingMenuItem>
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="role"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.role")}
                  description={field.value}
                >
                  <></>
                </SettingMenuItem>
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="plan"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.plan")}
                  description={field.value}
                >
                  <></>
                </SettingMenuItem>
              </FormItem>
            )}
          />

          <FormField
            control={userForm.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.status")}
                >
                  <FormControl>
                    <Select
                      disabled={!isOnline}
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue
                          placeholder={t(
                            "settingsPage.account.fields.selectStatus"
                          )}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectLabel>
                            {t("settingsPage.account.fields.status")}
                          </SelectLabel>
                          <SelectSeparator />
                          {statusOptions}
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
            control={userForm.control}
            name="createdAt"
            render={({ field }) => (
              <FormItem>
                <SettingMenuItem
                  layout={layout}
                  title={t("settingsPage.account.fields.joinedAt")}
                  description={
                    !userManager.userData
                      ? "—"
                      : field.value instanceof Date
                        ? field.value.toLocaleDateString(i18n.resolvedLanguage)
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
              onClick={() => userForm.reset(user)}
            >
              {t("workspace.fields.reset")}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
});

export default AccountTab;
