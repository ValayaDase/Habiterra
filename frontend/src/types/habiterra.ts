export type TaskCategory =
  | 'Academics'
  | 'DSA'
  | 'Development'
  | 'Aptitude'
  | 'Projects'
  | 'Personal';

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'completed' | 'missed';
export type TaskType = 'normal' | 'consistency';
export type IslandHealth = 'flourishing' | 'steady' | 'slowed' | 'recovering';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  college?: string;
  course?: string;
  academicYear?: string;
  goals: string[];
  availability: {
    dailyHours: number;
    preferredTiming: 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible';
    focusLength: number;
  };
  onboardingCompleted: boolean;
  onboardingStep: number;
  tutorialCompleted: boolean;
  worldTheme: string;
  notificationSettings?: {
    dailyReminders: boolean;
    focusAlerts: boolean;
    recoveryPrompts: boolean;
    mentorDigest: boolean;
  };
  themePreference?: 'warm-cream' | 'sage-mist';
}

export interface TaskItem {
  _id: string;
  title: string;
  description: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  taskType?: TaskType;
  requiredDailyFocusMinutes?: number;
  requiredDailySessions?: number;
  dailyCompletionHistory?: Array<{
    dateKey: string;
    completedAt: string;
    focusMinutes: number;
    sessionsCount: number;
    rewardClaimed: boolean;
    coinsAwarded: number;
  }>;
  actualMinutes?: number;
  todayFocusMinutes?: number;
  todaySessionsCount?: number;
  completedToday?: boolean;
  rewardAmount?: number;
  dueDate: string;
  estimatedMinutes: number;
  isRecurring: boolean;
  recurrencePattern: 'none' | 'daily' | 'weekdays' | 'weekly';
  isProjectMilestone: boolean;
  dependsOnTaskId?: string | null;
  parentTaskId?: string;
  postponedCount?: number;
  scheduledStart?: string;
  scheduledEnd?: string;
  userPriorityOverride?: boolean;
  priorityScore?: number;
  suggestedPriority?: TaskPriority;
  effectivePriority?: TaskPriority;
  priorityReason?: string;
  blockedByTitle?: string;
  completedAt?: string;
  rewardClaimed: boolean;
  coinsAwarded: number;
  createdAt: string;
}

export interface SubtaskSuggestion {
  title: string;
  category: TaskCategory;
  estimatedMinutes: number;
  priority: TaskPriority;
}

export interface ProposedScheduleBlock {
  taskId: string;
  title: string;
  category: TaskCategory;
  priorityScore: number;
  scheduledStart: string;
  scheduledEnd: string;
  durationMinutes: number;
  breakMinutesAfter: number;
  reason: string;
}

export interface FlashcardEntry {
  _id: string;
  front: string;
  back: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
  lastQuality?: number;
  lastReviewedAt?: string;
}

export interface QuizAttemptEntry {
  _id: string;
  quizType: 'immediate' | 'delayed';
  scorePercent: number;
  totalQuestions: number;
  correctCount: number;
  takenAt: string;
}

export interface LearningTopicEntry {
  _id: string;
  subject: string;
  topic: string;
  notes: string;
  masteryScore: number;
  flashcards: FlashcardEntry[];
  quizAttempts: QuizAttemptEntry[];
  lastStudiedAt?: string;
}

export interface IntelligenceInsightEntry {
  id: string;
  title: string;
  method: string;
  detectedPattern: string;
  supportingEvidence: string;
  observationPeriod: string;
  observationCount: number;
  confidence: 'insufficient' | 'low' | 'medium' | 'high';
  sufficientData: boolean;
  recommendedAction: string;
}

export interface FocusSessionItem {
  _id: string;
  taskId?:
    | string
    | {
        _id: string;
        title: string;
        category: TaskCategory;
        taskType?: TaskType;
        status?: TaskStatus;
        requiredDailyFocusMinutes?: number;
        requiredDailySessions?: number;
        actualMinutes?: number;
      };
  title: string;
  category: TaskCategory;
  plannedMinutes: number;
  selectedDuration?: number;
  startedAt: string;
  lastResumedAt: string;
  pausedAt?: string;
  accumulatedActiveSeconds: number;
  interruptionsCount?: number;
  elapsedSeconds?: number;
  completedAt?: string;
  actualMinutes: number;
  actualDuration?: number;
  status: 'active' | 'paused' | 'completed' | 'interrupted' | 'cancelled';
  interruptionReason?: string;
  rewardType?: 'daily_consistency' | 'none';
  rewardClaimed: boolean;
  coinsAwarded: number;
}

export interface WalletTransactionItem {
  _id: string;
  type: 'earn' | 'spend' | 'bonus' | 'refund';
  amount: number;
  balanceAfter: number;
  category: string;
  description: string;
  createdAt: string;
}

export interface WalletData {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  earnedToday: number;
}

export type MarketplaceCategory =
  | 'Residential'
  | 'Commercial'
  | 'Infrastructure'
  | 'Education'
  | 'Healthcare'
  | 'Nature'
  | 'Recreation';

export interface MarketplaceCatalogItem {
  _id: string;
  slug: string;
  name: string;
  description: string;
  category: MarketplaceCategory;
  price: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  spriteKey: string;
  width: number;
  height: number;
  rotatable: boolean;
  isRoad: boolean;
  requiresRoadAccess: boolean;
  serviceCapacity: number;
  happinessContribution: number;
  unlockCondition: string;
  minCityLevel: number;
  minConsistencyScore: number;
  ownedCount?: number;
}

export interface InventoryItemEntry {
  _id: string;
  itemSlug: string;
  quantityOwned: number;
  quantityPlaced: number;
  quantityAvailable: number;
  lastAcquiredAt: string;
  item: MarketplaceCatalogItem;
}

export interface CityMetrics {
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

export interface WorldData {
  _id: string;
  name: string;
  theme: string;
  gridWidth: number;
  gridHeight: number;
  expansionLevel: number;
  unlockedBounds?: { minX: number; minY: number; maxX: number; maxY: number };
  cityCenter: { x: number; y: number; width: number; height: number };
  islandHealth: IslandHealth;
  energy: number;
  consistencyScore: number;
  streakDays: number;
  lastActiveDate: string;
  missedDaysCount: number;
  recoveryModeActive: boolean;
  blockedTiles: Array<{ x: number; y: number; terrain: 'water' | 'cliff' | 'pond' }>;
  cityMetrics: CityMetrics;
}

export interface WorldObjectEntry {
  _id: string;
  itemId: MarketplaceCatalogItem | string;
  itemSlug: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  isStarter: boolean;
  isConnectedToRoad: boolean;
  isOperational: boolean;
}

export interface RecoveryMissionEntry {
  _id: string;
  title: string;
  description: string;
  missionType: 'focus' | 'task' | 'study' | 'personal';
  targetMinutes: number;
  targetCount: number;
  rewardCoins: number;
  energyRestore: number;
  status: 'active' | 'completed';
}

export interface ConsistencyLogEntry {
  _id: string;
  dateKey: string;
  tasksCompleted: number;
  tasksMissed: number;
  focusMinutes: number;
  recoveryCompleted: number;
  consistencyScore: number;
  energy: number;
  islandHealth: IslandHealth;
  note: string;
}

export interface AchievementEntry {
  _id: string;
  key: string;
  title: string;
  description: string;
  badgeColor: 'pink' | 'sage' | 'brown' | 'forest';
  coinsAwarded: number;
  unlockedAt: string;
}
