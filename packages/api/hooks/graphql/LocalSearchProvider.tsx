import { createContext, type ReactNode } from "react";
import type { SearchLocalAdapter } from "@api/hooks/graphql/adapters/adapter.type";

export type LocalSearchField =
  | "searchRootShelves"
  | "searchSubShelves"
  | "searchMaterials"
  | "searchBlockPacks"
  | "searchItems"
  | "searchStations"
  | "searchRoutines"
  | "searchRoutineTasks"
  | "searchRoutineTags";

export interface LocalSearchRuntime {
  scope: string;
  enabled: boolean;
  virtual: boolean;
  adapters: Record<LocalSearchField, SearchLocalAdapter>;
}

export const LocalSearchContext = createContext<LocalSearchRuntime | undefined>(
  undefined
);

export function LocalSearchProvider({
  value,
  children,
}: {
  value: LocalSearchRuntime;
  children: ReactNode;
}) {
  return (
    <LocalSearchContext.Provider value={value}>
      {children}
    </LocalSearchContext.Provider>
  );
}
