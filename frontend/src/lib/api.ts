import axios from 'axios';
import type {
  AchievementEntry,
  ConsistencyLogEntry,
  FocusSessionItem,
  IntelligenceInsightEntry,
  InventoryItemEntry,
  LearningTopicEntry,
  MarketplaceCatalogItem,
  ProposedScheduleBlock,
  RecoveryMissionEntry,
  SubtaskSuggestion,
  TaskCategory,
  TaskItem,
  TaskPriority,
  UserProfile,
  WalletData,
  WalletTransactionItem,
  WorldData,
  WorldObjectEntry,
} from '@/types/habiterra';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export const apiClient = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractApiError(err: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { message?: string } | undefined)?.message || err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export const authApi = {
  register: async (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }) => {
    const { data } = await apiClient.post<{ success: boolean; user: UserProfile; message: string }>(
      '/auth/register',
      payload
    );
    return data;
  },
  login: async (payload: { email: string; password: string; rememberMe?: boolean }) => {
    const { data } = await apiClient.post<{ success: boolean; user: UserProfile; message: string }>(
      '/auth/login',
      payload
    );
    return data;
  },
  logout: async () => {
    const { data } = await apiClient.post<{ success: boolean }>('/auth/logout');
    return data;
  },
  me: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      user: UserProfile;
      googleAuthEnabled: boolean;
    }>('/auth/me');
    return data;
  },
  forgotPassword: async (email: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      message: string;
      devResetToken?: string;
    }>('/auth/forgot-password', { email });
    return data;
  },
  resetPassword: async (payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }) => {
    const { data } = await apiClient.post<{ success: boolean; message: string }>(
      '/auth/reset-password',
      payload
    );
    return data;
  },
  googleStatus: async () => {
    const { data } = await apiClient.get<{ success: boolean; enabled: boolean; message: string }>(
      '/auth/google'
    );
    return data;
  },
};

export const onboardingApi = {
  get: async () => {
    const { data } = await apiClient.get('/onboarding');
    return data as {
      success: boolean;
      onboarding: {
        step: number;
        onboardingCompleted: boolean;
        tutorialCompleted: boolean;
        fullName: string;
        college: string;
        course: string;
        academicYear: string;
        avatarUrl: string;
        goals: string[];
        availability: UserProfile['availability'];
        worldTheme: string;
        worldName: string;
      };
      world: WorldData;
      objects: WorldObjectEntry[];
    };
  },
  save: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.post('/onboarding', payload);
    return data as {
      success: boolean;
      user: UserProfile;
      world: WorldData;
      objects: WorldObjectEntry[];
    };
  },
};

export const usersApi = {
  updateProfile: async (payload: Partial<UserProfile>) => {
    const { data } = await apiClient.patch<{ success: boolean; user: UserProfile; message: string }>(
      '/users/profile',
      payload
    );
    return data;
  },
  changePassword: async (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    const { data } = await apiClient.post<{ success: boolean; message: string }>(
      '/users/password',
      payload
    );
    return data;
  },
  deleteAccount: async (confirmation: string) => {
    const { data } = await apiClient.delete<{ success: boolean; message: string }>(
      '/users/account',
      { data: { confirmation } }
    );
    return data;
  },
};

export const tasksApi = {
  list: async (params?: {
    view?: string;
    category?: string;
    priority?: string;
    status?: string;
    search?: string;
    sort?: string;
  }) => {
    const { data } = await apiClient.get<{ success: boolean; tasks: TaskItem[] }>('/tasks', {
      params,
    });
    return data.tasks;
  },
  create: async (payload: {
    title: string;
    description?: string;
    category: TaskCategory;
    priority: TaskPriority;
    taskType?: 'normal' | 'consistency';
    requiredDailyFocusMinutes?: number;
    requiredDailySessions?: number;
    dueDate?: string;
    estimatedMinutes: number;
    isRecurring?: boolean;
    recurrencePattern?: 'none' | 'daily' | 'weekdays' | 'weekly';
    isProjectMilestone?: boolean;
    dependsOnTaskId?: string | null;
    userPriorityOverride?: boolean;
  }) => {
    const { data } = await apiClient.post<{ success: boolean; task: TaskItem }>('/tasks', payload);
    return data.task;
  },
  update: async (id: string, payload: Partial<TaskItem>) => {
    const { data } = await apiClient.patch<{ success: boolean; task: TaskItem }>(
      `/tasks/${id}`,
      payload
    );
    return data.task;
  },
  delete: async (id: string) => {
    const { data } = await apiClient.delete<{ success: boolean }>(`/tasks/${id}`);
    return data;
  },
  complete: async (id: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      alreadyCompleted: boolean;
      task: TaskItem;
      coinsAwarded: number;
      walletBalance: number;
      world?: WorldData;
    }>(`/tasks/${id}/complete`);
    return data;
  },
  postpone: async (id: string, days = 1) => {
    const { data } = await apiClient.post<{ success: boolean; task: TaskItem; message: string }>(
      `/tasks/${id}/postpone`,
      { days }
    );
    return data;
  },
  decompose: async (id: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      parentTaskId: string;
      parentTitle: string;
      subtasks: SubtaskSuggestion[];
      source: 'gemini' | 'deterministic';
    }>(`/tasks/${id}/decompose`);
    return data;
  },
  approveSubtasks: async (id: string, subtasks: SubtaskSuggestion[]) => {
    const { data } = await apiClient.post<{
      success: boolean;
      subtasks: TaskItem[];
      message: string;
    }>(`/tasks/${id}/subtasks/approve`, { subtasks });
    return data;
  },
  proposeSchedule: async (targetDate?: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      blocks: ProposedScheduleBlock[];
      unscheduled: Array<{ taskId: string; title: string; reason: string }>;
      totalScheduledMinutes: number;
      availableBudgetMinutes: number;
    }>('/tasks/schedule/propose', { targetDate });
    return data;
  },
  applySchedule: async (
    blocks: Array<{ taskId: string; scheduledStart: string; scheduledEnd: string }>
  ) => {
    const { data } = await apiClient.post<{
      success: boolean;
      updatedCount: number;
      message: string;
    }>('/tasks/schedule/apply', { blocks });
    return data;
  },
};

export const focusApi = {
  getState: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      activeSession: FocusSessionItem | null;
      history: FocusSessionItem[];
    }>('/focus');
    return data;
  },
  start: async (payload: {
    taskId: string;
    title?: string;
    category?: TaskCategory;
    plannedMinutes: number;
  }) => {
    const { data } = await apiClient.post<{ success: boolean; session: FocusSessionItem }>(
      '/focus/start',
      payload
    );
    return data.session;
  },
  pause: async (id: string) => {
    const { data } = await apiClient.post<{ success: boolean; session: FocusSessionItem }>(
      `/focus/${id}/pause`
    );
    return data.session;
  },
  resume: async (id: string) => {
    const { data } = await apiClient.post<{ success: boolean; session: FocusSessionItem }>(
      `/focus/${id}/resume`
    );
    return data.session;
  },
  complete: async (id: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      alreadyCompleted: boolean;
      session: FocusSessionItem;
      task?: TaskItem | null;
      dailyProgress?: {
        focusMinutesToday: number;
        requiredFocusMinutes: number;
        sessionsToday: number;
        requiredSessions: number;
        completedToday: boolean;
      } | null;
      rewardEligible: boolean;
      coinsAwarded: number;
      walletBalance: number;
      message: string;
    }>(`/focus/${id}/complete`);
    return data;
  },
  cancel: async (id: string, reason?: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      session: FocusSessionItem;
      coinsAwarded: number;
      message: string;
    }>(`/focus/${id}/cancel`, reason ? { reason } : {});
    return data;
  },
};

export const economyApi = {
  getWallet: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      wallet: WalletData;
      recentTransactions: WalletTransactionItem[];
    }>('/wallet');
    return data;
  },
  getTransactions: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      transactions: WalletTransactionItem[];
    }>('/wallet/transactions');
    return data.transactions;
  },
  getMarketplace: async (params?: {
    category?: string;
    search?: string;
    maxPrice?: number;
    sort?: string;
  }) => {
    const { data } = await apiClient.get<{
      success: boolean;
      items: MarketplaceCatalogItem[];
      balance: number;
    }>('/marketplace', { params });
    return data;
  },
  purchase: async (payload: {
    itemSlug: string;
    quantity: number;
    idempotencyKey?: string;
  }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      item: MarketplaceCatalogItem;
      quantity: number;
      totalCost: number;
      wallet: WalletData;
      message: string;
    }>('/marketplace/purchase', payload);
    return data;
  },
  getInventory: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      items: InventoryItemEntry[];
    }>('/inventory');
    return data.items;
  },
  placeInventoryItem: async (
    inventoryId: string,
    payload: { x: number; y: number; rotation?: 0 | 90 | 180 | 270 }
  ) => {
    const { data } = await apiClient.post<{
      success: boolean;
      world: WorldData;
      object: WorldObjectEntry;
      message: string;
    }>(`/inventory/${inventoryId}/place`, payload);
    return data;
  },
};

export const worldApi = {
  get: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      world: WorldData;
      objects: WorldObjectEntry[];
    }>('/world');
    return data;
  },
  saveLayout: async (payload: {
    worldName?: string;
    objects: Array<{ id: string; x: number; y: number; rotation: 0 | 90 | 180 | 270 }>;
  }) => {
    const { data } = await apiClient.patch<{
      success: boolean;
      world: WorldData;
      objects: WorldObjectEntry[];
      message: string;
    }>('/world/layout', payload);
    return data;
  },
  removeObject: async (objectId: string) => {
    const { data } = await apiClient.delete<{
      success: boolean;
      world: WorldData;
      objects: WorldObjectEntry[];
      message: string;
    }>(`/world/objects/${objectId}`);
    return data;
  },
  expand: async () => {
    const { data } = await apiClient.post<{
      success: boolean;
      world: WorldData;
      objects: WorldObjectEntry[];
      message: string;
    }>('/world/expand');
    return data;
  },
};

export const consistencyApi = {
  get: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      score: number;
      energy: number;
      streakDays: number;
      lifetimeProductiveDays: number;
      claimedMilestones: number[];
      milestoneHistory: Array<{
        days: number;
        rewardSlug: string;
        rewardName: string;
        unlockedAt: string;
      }>;
      milestones: Array<{
        days: number;
        slug: string;
        name: string;
        badge: string;
        unlocked: boolean;
        progressPercent: number;
      }>;
      missedDaysCount: number;
      islandHealth: WorldData['islandHealth'];
      recoveryModeActive: boolean;
      todayCheckIn: ConsistencyLogEntry & {
        energyLevel?: number;
        sleepHours?: number;
        stressLevel?: number;
        workloadLevel?: number;
        checkInNote?: string;
      } | null;
      checkInGuidance: {
        suggestedMode: 'rest' | 'light' | 'balanced' | 'deep';
        recommendations: string[];
      } | null;
      weeklySummary: {
        tasksCompleted: number;
        tasksMissed: number;
        focusMinutes: number;
        focusSessions: number;
      };
      dailyConsistencySummary?: {
        dateKey: string;
        completedToday: boolean;
        requiredFocusMinutes: number;
        completedFocusMinutes: number;
        remainingFocusMinutes: number;
        dailyRewardCoins: number;
        dailyRewardEarnedToday: boolean;
        streakDays: number;
        tasks: Array<{
          taskId: string;
          title: string;
          category: TaskCategory;
          requiredFocusMinutes: number;
          requiredSessions: number;
          completedFocusMinutes: number;
          completedSessions: number;
          remainingMinutes: number;
          completedToday: boolean;
          rewardClaimedToday: boolean;
          dailyRewardCoins: number;
        }>;
      };
      recoveryMissions: RecoveryMissionEntry[];
      history: ConsistencyLogEntry[];
      disclaimer: string;
    }>('/consistency');
    return data;
  },
  submitCheckIn: async (payload: {
    energyLevel: number;
    sleepHours: number;
    stressLevel: number;
    workloadLevel: number;
    checkInNote?: string;
  }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      message: string;
      guidance: { suggestedMode: string; recommendations: string[] };
    }>('/consistency/check-in', payload);
    return data;
  },
  simulateMiss: async (days = 3) => {
    const { data } = await apiClient.post<{
      success: boolean;
      message: string;
      world: WorldData;
      recoveryMissions: RecoveryMissionEntry[];
    }>('/consistency/simulate-miss', { days });
    return data;
  },
  completeRecovery: async (missionId: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      message: string;
      world: WorldData;
      coinsAwarded: number;
      remainingMissions: RecoveryMissionEntry[];
    }>('/recovery/complete', { missionId });
    return data;
  },
};

export const analyticsApi = {
  getDashboard: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      todayProgress: {
        completed: number;
        remaining: number;
        total: number;
        percentage: number;
        dailyGoalTarget: number;
      };
      wallet: WalletData & { recentTransactions: WalletTransactionItem[] };
      consistency: {
        score: number;
        energy: number;
        streakDays: number;
        islandHealth: WorldData['islandHealth'];
        recoveryModeActive: boolean;
        weeklyFocusMinutes: number;
        recoveryMissionsCount: number;
      };
      commitments: TaskItem[];
      world: WorldData;
      worldObjects: WorldObjectEntry[];
    }>('/analytics/dashboard');
    return data;
  },
  getOverview: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      overview: {
        totalTasks: number;
        completedTasks: number;
        missedTasks: number;
        completionRate: number;
        totalFocusMinutes: number;
        totalFocusHours: number;
        focusSessionCount: number;
        wallet: { balance: number; totalEarned: number; totalSpent: number };
        worldObjectsCount: number;
        consistencyScore: number;
        islandHealth: WorldData['islandHealth'];
        streakDays: number;
        achievements: AchievementEntry[];
        recentTransactions: WalletTransactionItem[];
      };
    }>('/analytics/overview');
    return data.overview;
  },
  getWeekly: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      weekly: Array<{
        dateKey: string;
        label: string;
        focusMinutes: number;
        tasksCompleted: number;
        coinsEarned: number;
        coinsSpent: number;
        consistencyScore: number;
      }>;
      heatmap: Array<{ dateKey: string; count: number; focusMinutes: number }>;
    }>('/analytics/weekly');
    return data;
  },
  getCategories: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      categories: Array<{
        category: string;
        totalTasks: number;
        completedTasks: number;
        focusMinutes: number;
      }>;
    }>('/analytics/categories');
    return data.categories;
  },
  getIntelligence: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      metrics: {
        completionRate: number;
        postponementRate: number;
        avgCompletionDelayHours: number | null;
        avgFocusMinutes: number;
        totalInterruptions: number;
        workloadRatio: number;
        availableMinutes: number;
        todayPendingMinutes: number;
        immediateRetentionAvg: number | null;
        delayedRetentionAvg: number | null;
        dueFlashcardsCount: number;
        durationCalibrationSlope: number;
      };
      timeSlots: Array<{ key: string; label: string; tasks: number; focusMin: number; score: number }>;
      trends: Array<{ dateKey: string; rawScore: number; sma7: number; ema: number }>;
      behavioralClusters: {
        clusterCount: number;
        centroids: number[][];
        anomalyDays: string[];
      } | null;
      decisionRule: string;
      narrativeSummary: string | null;
      insights: IntelligenceInsightEntry[];
    }>('/analytics/intelligence');
    return data;
  },
};

export const learningApi = {
  getTopics: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      topics: LearningTopicEntry[];
      retention: {
        dueCardsCount: number;
        immediateAvg: number | null;
        delayedAvg: number | null;
        retentionDropDetected: boolean;
        recommendations: Array<{
          topicId: string;
          subject: string;
          topic: string;
          reason: string;
        }>;
      };
    }>('/learning/topics');
    return data;
  },
  createTopic: async (payload: { subject: string; topic: string; notes?: string }) => {
    const { data } = await apiClient.post<{ success: boolean; topic: LearningTopicEntry }>(
      '/learning/topics',
      payload
    );
    return data.topic;
  },
  addFlashcard: async (topicId: string, payload: { front: string; back: string }) => {
    const { data } = await apiClient.post<{ success: boolean; topic: LearningTopicEntry }>(
      `/learning/topics/${topicId}/flashcards`,
      payload
    );
    return data.topic;
  },
  reviewFlashcard: async (topicId: string, cardId: string, quality: number) => {
    const { data } = await apiClient.post<{
      success: boolean;
      topic: LearningTopicEntry;
      sm2: { repetitions: number; intervalDays: number; easeFactor: number; nextReviewAt: string };
    }>(`/learning/topics/${topicId}/flashcards/${cardId}/review`, { quality });
    return data;
  },
  recordQuiz: async (
    topicId: string,
    payload: { quizType: 'immediate' | 'delayed'; totalQuestions: number; correctCount: number }
  ) => {
    const { data } = await apiClient.post<{ success: boolean; topic: LearningTopicEntry }>(
      `/learning/topics/${topicId}/quiz`,
      payload
    );
    return data.topic;
  },
};

export const aiApi = {
  chat: async (payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      reply: string;
      suggestions: string[];
      source: 'gemini' | 'fallback';
    }>('/ai/mentor', payload);
    return data;
  },
  recommendations: async () => {
    const { data } = await apiClient.post<{
      success: boolean;
      contextSummary: {
        consistencyScore: number;
        energy: number;
        islandHealth: WorldData['islandHealth'];
        pendingTasksCount: number;
      };
      recommendations: Array<{
        id: string;
        title: string;
        reason: string;
        actionLabel: string;
        actionHref: string;
      }>;
    }>('/ai/recommendations');
    return data;
  },
};
