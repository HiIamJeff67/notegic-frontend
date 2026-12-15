import {
  createContext,
  type Dispatch,
  type SetStateAction,
  useContext,
} from "react";

export type AppCommandIcon =
  | "dashboard"
  | "routines"
  | "trash"
  | "document"
  | "preferences"
  | "shelves"
  | "station"
  | "routineTag"
  | "rootShelf"
  | "subShelf"
  | "material"
  | "blockPack"
  | "routine"
  | "routineTask"
  | "orchestrate"
  | "overview"
  | "records"
  | "create"
  | "report"
  | "rename"
  | "inspector"
  | "account"
  | "appearance"
  | "editor"
  | "offline"
  | "privacy"
  | "browser"
  | "notifications"
  | "about"
  | "identity"
  | "keys"
  | "upgrade"
  | "security"
  | "binding"
  | "accountChanges";

export type AppCommandHint =
  | "command"
  | "domain"
  | "operation"
  | "setting"
  | "rootShelf"
  | "subShelf"
  | "material"
  | "blockPack"
  | "station"
  | "routine"
  | "routineTask"
  | "routineTag";

export type AppCommandCandidate = {
  id: string;
  label: string;
  hint: AppCommandHint;
  icon?: AppCommandIcon;
  group: "navigation" | "domain" | "settings" | "operation" | "instance";
};

export type AppCommandStep = {
  kind: string;
  domain?: string;
};

type AppCommandContextValue = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  query: string;
  setQuery: (query: string) => void;
  steps: AppCommandStep[];
  path: string[];
  prompt: string | null;
  candidates: AppCommandCandidate[];
  choose: (id: string) => boolean | Promise<boolean>;
  visit: (index: number) => void;
  back: () => void;
  reset: () => void;
};

export const AppCommandContext = createContext<AppCommandContextValue | null>(
  null
);

export const useAppCommand = () => {
  const context = useContext(AppCommandContext);
  if (!context) {
    throw new Error("useAppCommand must be used within an AppCommandProvider");
  }
  return context;
};
