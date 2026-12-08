import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IWorldObject extends Document {
  userId: Types.ObjectId;
  worldId: Types.ObjectId;
  itemId: Types.ObjectId;
  itemSlug: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  isStarter: boolean;
  isConnectedToRoad: boolean;
  isOperational: boolean;
  placedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const worldObjectSchema = new Schema<IWorldObject>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    worldId: { type: Schema.Types.ObjectId, ref: 'World', required: true, index: true },
    itemId: { type: Schema.Types.ObjectId, ref: 'MarketplaceItem', required: true },
    itemSlug: { type: String, required: true },
    x: { type: Number, required: true, min: 0 },
    y: { type: Number, required: true, min: 0 },
    width: { type: Number, default: 1, min: 1, max: 4 },
    height: { type: Number, default: 1, min: 1, max: 4 },
    rotation: { type: Number, enum: [0, 90, 180, 270], default: 0 },
    isStarter: { type: Boolean, default: false },
    isConnectedToRoad: { type: Boolean, default: true },
    isOperational: { type: Boolean, default: true },
    placedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

worldObjectSchema.index({ worldId: 1, x: 1, y: 1 });

export const WorldObject = mongoose.model<IWorldObject>('WorldObject', worldObjectSchema);
