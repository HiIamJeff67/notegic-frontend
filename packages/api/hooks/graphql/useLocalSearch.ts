import { useContext } from "react";
import { LocalSearchContext } from "@api/hooks/graphql/LocalSearchProvider";

export function useLocalSearch() {
  const runtime = useContext(LocalSearchContext);

  if (!runtime) throw new Error("LocalSearchProvider is missing");

  return runtime;
}
