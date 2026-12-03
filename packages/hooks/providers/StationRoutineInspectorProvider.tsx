import { createContext, type ReactNode, useState } from "react";

export type StationRoutineInspectorTarget =
  | { type: "station"; id: string }
  | { type: "routine"; id: string };

type StationRoutineInspectorValue = {
  target: StationRoutineInspectorTarget | null;
  openInspector: (target: StationRoutineInspectorTarget) => void;
  closeInspector: () => void;
};

export const StationRoutineInspectorContext = createContext<
  StationRoutineInspectorValue | undefined
>(undefined);

export const StationRoutineInspectorProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [target, setTarget] = useState<StationRoutineInspectorTarget | null>(
    null
  );

  return (
    <StationRoutineInspectorContext.Provider
      value={{
        target,
        openInspector: setTarget,
        closeInspector: () => setTarget(null),
      }}
    >
      {children}
    </StationRoutineInspectorContext.Provider>
  );
};
