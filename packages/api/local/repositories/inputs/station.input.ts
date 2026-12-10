import type {
  AccessControlPermission,
  SupportedIcon,
} from "@api/interfaces/enums";

export type UpsertManyInput = {
  ownerPublicId: string;
  stations: {
    id: string;
    name: string;
    icon: SupportedIcon | null;
    headerBackgroundURL: string | null;
    permission: AccessControlPermission;
    routineCount: number;
    deletedAt: Date | null;
    updatedAt: Date;
    createdAt: Date;
  }[];
};

export type AcknowledgeStationInput = {
  id: string;
  sequence: number;
  createdAt?: Date;
  updatedAt?: Date;
  deletedAt?: Date | null;
};

export type GetOneInput = {
  id: string;
  ownerPublicId: string;
  isDeleted?: boolean;
};

export type GetManyInput = {
  ownerPublicId: string;
  areDeleted?: boolean;
};

export type CreateStationInput = {
  id: string;
  name: string;
  description: string;
  icon: SupportedIcon | null;
  headerBackgroundURL: string | null;
  ownerPublicId: string;
  at?: Date;
};

export type UpdateStationInput = {
  id: string;
  ownerPublicId: string;
  values: {
    name?: string;
    description?: string;
    icon?: SupportedIcon | null;
    headerBackgroundURL?: string | null;
  };
  setNull?: Record<string, boolean>;
  at?: Date;
};

export type RestoreStationInput = {
  id: string;
  ownerPublicId: string;
  at?: Date;
};

export type RestoreManyStationsInput = {
  ids: string[];
  ownerPublicId: string;
  at?: Date;
};

export type DeleteUnlistedStationsInput = {
  ownerPublicId: string;
  exceptIds: string[];
  at?: Date;
};

export type DeleteStationInput = {
  id: string;
  ownerPublicId: string;
  at?: Date;
};
