import { SupportedIcon } from "@lib/types/supportedIcon.type";
import type { UUID } from "crypto";

export type ItemType = "BlockPack" | "Material";

export interface MaterialNode {
  id: UUID;
  parentSubShelfId: UUID;
  name: string;
  size: number;
  contentType: string;
  parseMediaType: string;
  objectKey: string;
  deletedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;

  isOpen: boolean;
  nodeType: "Material";
}

export type MaterialRecord = Omit<
  MaterialNode,
  "id" | "parentSubShelfId" | "isOpen" | "nodeType"
> & {
  id: string;
  parentSubShelfId: string;
};

export interface BlockPackNode {
  id: UUID;
  parentSubShelfId: UUID;
  name: string;
  icon: SupportedIcon | null;
  headerBackgroundURL: string | null;
  blockCount: number;
  updatedAt: Date;
  createdAt: Date;

  isOpen: boolean;
  nodeType: "BlockPack";
}

export type BlockPackRecord = Omit<
  BlockPackNode,
  "id" | "parentSubShelfId" | "isOpen" | "nodeType"
> & {
  id: string;
  parentSubShelfId: string;
};
