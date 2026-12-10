import type {
  AccessControlPermission,
  SupportedIcon,
} from "@api/interfaces/enums";

export type UpsertManyOutput = boolean;

export type AcknowledgeStationOutput = void;

export type StationRecord = {
  id: string;
  name: string;
  description: string;
  icon: SupportedIcon | null;
  headerBackgroundURL: string | null;
  permission: AccessControlPermission;
  routineCount: number;
  deletedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
};

export type GetOneOutput = StationRecord | undefined;

export type GetManyOutput = Omit<StationRecord, "description">[];

export type CreateStationOutput = {
  id: string;
  sequence: number;
  createdAt: Date;
};

export type UpdateStationOutput = {
  id: string;
  sequence: number;
  updatedAt: Date;
};

export type RestoreStationOutput = UpdateStationOutput;

export type RestoreManyStationsOutput = UpdateStationOutput[];

export type DeleteUnlistedStationsOutput = boolean;

export type DeleteStationOutput = {
  id: string;
  sequence: number;
  deletedAt: Date;
};
