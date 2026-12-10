import type { SupportedIcon } from "@api/interfaces/enums";

export type UpsertManyInput = {
  ownerPublicId: string;
  routineTags: {
    id: string;
    name: string;
    color: string;
    icon: SupportedIcon | null;
    updatedAt: Date;
    createdAt: Date;
  }[];
};

export type AcknowledgeManyRoutineTagsInput = {
  tags: {
    id: string;
    sequence: number;
    createdAt?: Date;
    updatedAt?: Date;
  }[];
};

export type GetOneInput = {
  id: string;
  ownerPublicId: string;
};

export type GetManyInput = {
  ownerPublicId: string;
};

export type CreateManyRoutineTagsInput = {
  ownerPublicId: string;
  routineTags: {
    id: string;
    name: string;
    color: string;
    icon: SupportedIcon | null;
  }[];
};

export type UpdateManyRoutineTagsInput = {
  ownerPublicId: string;
  routineTags: {
    id: string;
    values: {
      name?: string;
      color?: string;
      icon?: SupportedIcon | null;
    };
    setNull?: Record<string, boolean>;
  }[];
};

export type HardDeleteUnlistedRoutineTagsInput = {
  ownerPublicId: string;
  exceptIds: string[];
};

export type HardDeleteManyRoutineTagsInput = {
  ownerPublicId: string;
  ids: string[];
};
