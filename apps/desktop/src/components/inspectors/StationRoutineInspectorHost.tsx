import { useStationRoutine } from "@/hooks/useStationRoutine";
import RoutineInspector from "@/components/inspectors/RoutineInspector";
import RoutineTagInspector from "@/components/inspectors/RoutineTagInspector";
import RoutineTaskInspector from "@/components/inspectors/RoutineTaskInspector";
import StationInspector from "@/components/inspectors/StationInspector";

const StationRoutineInspectorHost = () => {
  const stationRoutineManager = useStationRoutine();
  const inspectorTarget = stationRoutineManager.inspectorTarget;

  if (inspectorTarget === null) return null;

  if (inspectorTarget.type === "station") {
    return (
      <StationInspector
        stationId={inspectorTarget.id}
        isOpen
        onClose={stationRoutineManager.closeInspector}
      />
    );
  }

  if (inspectorTarget.type === "routine") {
    return (
      <RoutineInspector
        routineId={inspectorTarget.id}
        isOpen
        onClose={stationRoutineManager.closeInspector}
      />
    );
  }

  if (inspectorTarget.type === "routineTag") {
    return (
      <RoutineTagInspector
        routineTagId={inspectorTarget.id}
        isOpen
        onClose={stationRoutineManager.closeInspector}
      />
    );
  }

  return (
    <RoutineTaskInspector
      routineTaskId={inspectorTarget.id}
      isOpen
      onUpdated={inspectorTarget.onUpdated}
      onClose={stationRoutineManager.closeInspector}
    />
  );
};

export default StationRoutineInspectorHost;
