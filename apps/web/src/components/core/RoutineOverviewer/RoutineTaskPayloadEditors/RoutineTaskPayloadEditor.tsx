import { useSearchRootShelvesLazyQuery } from "@packages/api/hooks/graphql/useSearchShelves";
import { useSearchStationsLazyQuery } from "@packages/api/hooks/graphql/useSearchStations";
import { useSearchSubShelvesLazyQuery } from "@packages/api/hooks/graphql/useSearchSubShelves";
import type { PayloadSearch } from "./PayloadSearchPickers";
import { RoutineTaskPurpose } from "@packages/api/interfaces/enums";
import CreateBlockPackPayloadEditor from "./CreateBlockPackPayloadEditor/CreateBlockPackPayloadEditor";
import CreateRoutinePayloadEditor from "./CreateRoutinePayloadEditor/CreateRoutinePayloadEditor";
import CreateSubShelfPayloadEditor from "./CreateSubShelfPayloadEditor/CreateSubShelfPayloadEditor";
import JsonRoutineTaskPayloadEditor from "./JsonRoutineTaskPayloadEditor";
import UpdateBlockPackPayloadEditor from "./UpdateBlockPackPayloadEditor/UpdateBlockPackPayloadEditor";
import UpdateRoutinePayloadEditor from "./UpdateRoutinePayloadEditor/UpdateRoutinePayloadEditor";
import UpdateSubShelfPayloadEditor from "./UpdateSubShelfPayloadEditor/UpdateSubShelfPayloadEditor";

export interface RoutineTaskPayloadEditorProps {
  search: PayloadSearch;
  isOpen: boolean;
  purpose: RoutineTaskPurpose;
  initialPayload: string;
  onClose: () => void;
  onConfirm: (payload: string) => void;
}

const RoutineTaskPayloadEditor = (
  input: Omit<RoutineTaskPayloadEditorProps, "search">
) => {
  const [rootShelves] = useSearchRootShelvesLazyQuery();
  const [stations] = useSearchStationsLazyQuery();
  const [subShelves] = useSearchSubShelvesLazyQuery();
  const props: RoutineTaskPayloadEditorProps = {
    ...input,
    search: {
      rootShelves: async options => {
        const result = await rootShelves(options);
        return {
          data: result.data,
        };
      },
      stations: async options => {
        const result = await stations(options);
        return {
          data: result.data,
        };
      },
      subShelves: async options => {
        const result = await subShelves(options);
        return {
          data: result.data,
        };
      },
    },
  };

  switch (props.purpose) {
    case RoutineTaskPurpose.GetSubShelf:
    case RoutineTaskPurpose.DeleteSubShelf:
    case RoutineTaskPurpose.GetBlockPack:
    case RoutineTaskPurpose.DeleteBlockPack:
    case RoutineTaskPurpose.GetRoutine:
    case RoutineTaskPurpose.DeleteRoutine:
    case RoutineTaskPurpose.GetMaterial:
    case RoutineTaskPurpose.CreateMaterial:
    case RoutineTaskPurpose.UpdateMaterial:
    case RoutineTaskPurpose.DeleteMaterial:
      return <JsonRoutineTaskPayloadEditor {...props} />;
    case RoutineTaskPurpose.CreateSubShelf:
      return <CreateSubShelfPayloadEditor {...props} />;
    case RoutineTaskPurpose.UpdateSubShelf:
      return <UpdateSubShelfPayloadEditor {...props} />;
    case RoutineTaskPurpose.CreateBlockPack:
      return <CreateBlockPackPayloadEditor {...props} />;
    case RoutineTaskPurpose.UpdateBlockPack:
      return <UpdateBlockPackPayloadEditor {...props} />;
    case RoutineTaskPurpose.CreateRoutine:
      return <CreateRoutinePayloadEditor {...props} />;
    case RoutineTaskPurpose.UpdateRoutine:
      return <UpdateRoutinePayloadEditor {...props} />;
    default:
      return <JsonRoutineTaskPayloadEditor {...props} />;
  }
};

export default RoutineTaskPayloadEditor;
