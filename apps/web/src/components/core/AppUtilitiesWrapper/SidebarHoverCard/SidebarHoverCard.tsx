import { ContextMenuOpenContext } from "@packages/components/shadcn/context-menu";
import { HoverCard } from "@packages/components/shadcn/hover-card";
import { type ComponentProps, useContext, useState } from "react";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { MaxSidebarHoverDelay } from "@packages/hooks/providers/LocalPreferencesProvider";

const SidebarHoverCard = ({
  open,
  defaultOpen = false,
  onOpenChange,
  ...props
}: Omit<ComponentProps<typeof HoverCard>, "openDelay">) => {
  const { preferences } = useLocalPreferences();
  const contextMenuOpen = !!useContext(ContextMenuOpenContext)?.openMenu;
  const delay = preferences.sidebarHoverDelay;
  const enabled =
    delay < MaxSidebarHoverDelay && open !== false && !contextMenuOpen;
  const [card, setCard] = useState({ delay, enabled, open: defaultOpen });

  // Reset a pending/open preview when its policy changes, without remounting its trigger.
  if (card.delay !== delay || card.enabled !== enabled) {
    setCard({ delay, enabled, open: false });
  }

  return (
    <HoverCard
      closeDelay={100}
      {...props}
      openDelay={delay}
      open={enabled && (open ?? card.open)}
      onOpenChange={nextOpen => {
        setCard({ delay, enabled, open: enabled && nextOpen });
        onOpenChange?.(enabled && nextOpen);
      }}
    />
  );
};

export default SidebarHoverCard;
