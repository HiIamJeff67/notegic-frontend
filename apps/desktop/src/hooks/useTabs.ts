import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { useContext, useEffect } from "react";
import { TabsContext } from "@/providers/TabsProvider";

export const useTabs = () => {
  const tabs = useContext(TabsContext);

  if (tabs === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return tabs;
};

// A page rendered outside the window tabs, such as an isolated test fixture,
// has no tab to name.
export const useTabTitle = (title: string | null | undefined) => {
  const updateActiveTabTitle = useContext(TabsContext)?.updateActiveTabTitle;

  useEffect(() => {
    if (title) updateActiveTabTitle?.(title);
  }, [title, updateActiveTabTitle]);
};
