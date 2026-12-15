import { useAppCommand } from "@packages/components/hooks/useAppCommand";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
} from "@packages/components/shadcn/command";
import { useTranslation } from "@packages/hooks/useTranslation";
import { defaultFilter } from "cmdk";
import { useEffect, useId, useRef } from "react";
import AppCommandContent from "@/components/core/AppUtilitiesWrapper/AppCommand/AppCommandContent";
import AppCommandItem from "@/components/core/AppUtilitiesWrapper/AppCommand/AppCommandItem";
import AppCommandPath from "@/components/core/AppUtilitiesWrapper/AppCommand/AppCommandPath";

const AppCommand = () => {
  const { t } = useTranslation();
  const command = useAppCommand();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const { open, setOpen } = command;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(current => !current);
        return;
      }
      if (event.key === "Escape") {
        if (command.steps.length > 0) {
          command.back();
          return;
        }
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [command]);

  useEffect(() => {
    if (!open) {
      command.reset();
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-[60]">
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t("common.commandPalette")}
          className="app-command-panel pointer-events-auto absolute overflow-hidden text-popover-foreground"
        >
          <Command
            className="bg-transparent"
            filter={(_value, search, keywords) =>
              defaultFilter(keywords?.join(" ") ?? "", search)
            }
          >
            <CommandInput
              autoFocus
              value={command.query}
              onValueChange={command.setQuery}
              placeholder={t("common.searchCommands")}
            />
            <AppCommandPath
              path={command.path}
              prompt={command.prompt}
              onVisit={command.visit}
            />
            <AppCommandContent>
              <CommandEmpty>{t("common.commandEmpty")}</CommandEmpty>
              {(
                [
                  "navigation",
                  "domain",
                  "settings",
                  "operation",
                  "instance",
                ] as const
              ).map(group => {
                const title =
                  group === "navigation"
                    ? t("common.commandNavigation")
                    : group === "settings"
                      ? command.steps.some(
                          step =>
                            step.kind === "domain" &&
                            (step.domain === "preferences" ||
                              step.domain === "account")
                        )
                        ? t("common.commandQuickSettings")
                        : t("common.commandSettings")
                      : group === "operation"
                        ? t("common.commandActions")
                        : group === "domain" && command.steps.length === 0
                          ? t("common.commandDomains")
                          : t("common.commandSubdomains");
                const items = command.candidates.filter(
                  item => item.group === group
                );
                const inSettings = command.steps.some(
                  step =>
                    step.kind === "domain" &&
                    (step.domain === "preferences" || step.domain === "account")
                );
                const visible =
                  command.query.trim() === "" &&
                  inSettings &&
                  (group === "navigation" || group === "settings")
                    ? items.slice(0, 8)
                    : items;
                if (visible.length === 0) return null;
                return (
                  <CommandGroup
                    key={group}
                    heading={title}
                    className="overflow-visible p-0 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-left [&_[cmdk-group-heading]]:text-sm [&_[cmdk-group-heading]]:font-normal [&_[cmdk-group-items]]:flex [&_[cmdk-group-items]]:flex-col [&_[cmdk-group-items]]:gap-1"
                  >
                    {visible.map(item => (
                      <AppCommandItem
                        key={item.id}
                        id={item.id}
                        label={item.label}
                        hint={item.hint}
                        icon={item.icon}
                        onSelect={() => {
                          void Promise.resolve(command.choose(item.id)).then(
                            finished => {
                              if (finished) setOpen(false);
                            }
                          );
                        }}
                      />
                    ))}
                  </CommandGroup>
                );
              })}
            </AppCommandContent>
          </Command>
        </div>
      )}
    </div>
  );
};

export default AppCommand;
