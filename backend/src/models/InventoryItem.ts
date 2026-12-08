import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IInventoryItem extends Document {
  userId: Types.ObjectId;
  itemId: Types.ObjectId;
  itemSlug: string;
  quantityOwned: number;
  quantityPlaced: number;
  lastAcquiredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inventoryItemSchema = new Schema<IInventoryItem>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemId: { type: Schema.Types.ObjectId, ref: 'MarketplaceItem', required: true },
    itemSlug: { type: String, required: true },
    quantityOwned: { type: Number, required: true, default: 1, min: 0 },
    quantityPlaced: { type: Number, required: true, default: 0, min: 0 },
    lastAcquiredAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

inventoryItemSchema.index({ userId: 1, itemSlug: 1 }, { unique: true });

export const InventoryItem = mongoose.model<IInventoryItem>(
  'InventoryItem',
  inventoryItemSchema
);
