import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";

export enum ItemType {
  BlockPack = "BlockPack",
  Material = "Material",
}

export const AllItemTypes: ItemType[] = Object.values(ItemType);

export const ToTransactionEntityType = (
  itemType: ItemType
): TransactionEntityType => {
  switch (itemType) {
    case ItemType.BlockPack:
      return TransactionEntityType.BlockPack;
    case ItemType.Material:
      return TransactionEntityType.Material;
    default:
      return TransactionEntityType.BlockPack;
  }
};
