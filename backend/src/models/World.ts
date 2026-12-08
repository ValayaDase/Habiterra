import mongoose, { Document, Schema, Types } from 'mongoose';

export type IslandHealth = 'flourishing' | 'steady' | 'slowed' | 'recovering';

export interface ICityMetrics {
  happinessScore: number;
  necessities: {
    roadConnectivity: number;
    housing: number;
    foodMarkets: number;
    waterUtilities: number;
    natureRecreation: number;
    educationHealthcare: number;
  };
  populationCapacity: number;
  connectedBuildingsCount: number;
  totalBuildingsRequiringRoad: number;
  strongestNecessity: string;
  weakestNecessity: string;
  missingInfrastructure: string[];
  recommendations: string[];
  happinessExplanation: string[];
}

export interface IWorld extends Document {
  userId: Types.ObjectId;
  name: string;
  theme: string;
  gridWidth: number;
  gridHeight: number;
  expansionLevel: number;
  unlockedBounds: { minX: number; minY: number; maxX: number; maxY: number };
  cityCenter: { x: number; y: number; width: number; height: number };
  islandHealth: IslandHealth;
  energy: number;
  consistencyScore: number;
  streakDays: number;
  lifetimeProductiveDays: number;
  claimedMilestones: number[];
  milestoneHistory: Array<{
    days: number;
    rewardSlug: string;
    rewardName: string;
    unlockedAt: Date;
  }>;
  lastActiveDate: string;
  missedDaysCount: number;
  recoveryModeActive: boolean;
  blockedTiles: Array<{ x: number; y: number; terrain: 'water' | 'cliff' | 'pond' }>;
  cityMetrics: ICityMetrics;
  createdAt: Date;
  updatedAt: Date;
}

const worldSchema = new Schema<IWorld>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    name: { type: String, default: 'Willowvale Town', trim: true, maxlength: 80 },
    theme: { type: String, default: 'cozy-pixel-city' },
    gridWidth: { type: Number, default: 24, min: 6, max: 32 },
    gridHeight: { type: Number, default: 18, min: 6, max: 24 },
    expansionLevel: { type: Number, default: 1, min: 1, max: 4 },
    unlockedBounds: {
      minX: { type: Number, default: 2 },
      minY: { type: Number, default: 2 },
      maxX: { type: Number, default: 21 },
      maxY: { type: Number, default: 15 },
    },
    cityCenter: {
      x: { type: Number, default: 11 },
      y: { type: Number, default: 8 },
      width: { type: Number, default: 2 },
      height: { type: Number, default: 2 },
    },
    islandHealth: {
      type: String,
      enum: ['flourishing', 'steady', 'slowed', 'recovering'],
      default: 'steady',
    },
    energy: { type: Number, default: 78, min: 0, max: 100 },
    consistencyScore: { type: Number, default: 72, min: 0, max: 100 },
    streakDays: { type: Number, default: 1, min: 0 },
    lifetimeProductiveDays: { type: Number, default: 1, min: 0 },
    claimedMilestones: { type: [Number], default: [] },
    milestoneHistory: {
      type: [
        {
          days: { type: Number, required: true },
          rewardSlug: { type: String, required: true },
          rewardName: { type: String, required: true },
          unlockedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    lastActiveDate: { type: String, default: '' },
    missedDaysCount: { type: Number, default: 0, min: 0 },
    recoveryModeActive: { type: Boolean, default: false },
    blockedTiles: {
      type: [
        {
          x: { type: Number, required: true },
          y: { type: Number, required: true },
          terrain: { type: String, enum: ['water', 'cliff', 'pond'], required: true },
        },
      ],
      default: [],
    },
    cityMetrics: {
      happinessScore: { type: Number, default: 55 },
      necessities: {
        roadConnectivity: { type: Number, default: 100 },
        housing: { type: Number, default: 40 },
        foodMarkets: { type: Number, default: 0 },
        waterUtilities: { type: Number, default: 50 },
        natureRecreation: { type: Number, default: 45 },
        educationHealthcare: { type: Number, default: 0 },
      },
      populationCapacity: { type: Number, default: 12 },
      connectedBuildingsCount: { type: Number, default: 2 },
      totalBuildingsRequiringRoad: { type: Number, default: 2 },
      strongestNecessity: { type: String, default: 'Road Connectivity' },
      weakestNecessity: { type: String, default: 'Food & Markets' },
      missingInfrastructure: { type: [String], default: [] },
      recommendations: { type: [String], default: [] },
      happinessExplanation: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

export const World = mongoose.model<IWorld>('World', worldSchema);
