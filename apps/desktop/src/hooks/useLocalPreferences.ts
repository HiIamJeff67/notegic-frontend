import { useContext } from "react";
import { LocalPreferencesContext } from "@packages/hooks/providers/LocalPreferencesProvider";
import type { LocalPreferencesContextValue } from "../providers/LocalPreferencesProvider";

export const useLocalPreferences = () => {
  const context = useContext(LocalPreferencesContext);

  if (!context)
    throw new Error(
      "useLocalPreferences must be used within LocalPreferencesProvider."
    );

  return context as LocalPreferencesContextValue;
};
