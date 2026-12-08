import mongoose, { Document, Schema } from 'mongoose';

export type MarketplaceCategory =
  | 'Residential'
  | 'Commercial'
  | 'Infrastructure'
  | 'Education'
  | 'Healthcare'
  | 'Nature'
  | 'Recreation';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface IMarketplaceItem extends Document {
  slug: string;
  name: string;
  description: string;
  category: MarketplaceCategory;
  price: number;
  rarity: ItemRarity;
  spriteKey: string;
  width: number;
  height: number;
  rotatable: boolean;
  isRoad: boolean;
  requiresRoadAccess: boolean;
  serviceCapacity: number;
  happinessContribution: number;
  unlockCondition: string;
  isMilestoneExclusive: boolean;
  minCityLevel: number;
  minConsistencyScore: number;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const marketplaceItemSchema = new Schema<IMarketplaceItem>(
  {
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'Residential',
        'Commercial',
        'Infrastructure',
        'Education',
        'Healthcare',
        'Nature',
        'Recreation',
      ],
      required: true,
      index: true,
    },
    price: { type: Number, required: true, min: 0 },
    rarity: {
      type: String,
      enum: ['common', 'uncommon', 'rare', 'epic'],
      default: 'common',
    },
    spriteKey: { type: String, required: true },
    width: { type: Number, default: 1, min: 1, max: 4 },
    height: { type: Number, default: 1, min: 1, max: 4 },
    rotatable: { type: Boolean, default: true },
    isRoad: { type: Boolean, default: false },
    requiresRoadAccess: { type: Boolean, default: true },
    serviceCapacity: { type: Number, default: 0, min: 0 },
    happinessContribution: { type: Number, default: 5, min: 0 },
    unlockCondition: { type: String, default: 'Available from day one' },
    isMilestoneExclusive: { type: Boolean, default: false },
    minCityLevel: { type: Number, default: 1, min: 1 },
    minConsistencyScore: { type: Number, default: 0, min: 0, max: 100 },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const MarketplaceItem = mongoose.model<IMarketplaceItem>(
  'MarketplaceItem',
  marketplaceItemSchema
);
