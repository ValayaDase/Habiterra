import { z } from 'zod';

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must include at least one letter')
      .regex(/[0-9]/, 'Password must include at least one number'),
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'You must accept the terms to continue',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10, 'Reset token is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must include a letter')
      .regex(/[0-9]/, 'Password must include a number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const onboardingSchema = z.object({
  step: z.number().int().min(1).max(8).optional(),
  fullName: z.string().trim().min(2).max(100).optional(),
  college: z.string().trim().max(140).optional(),
  course: z.string().trim().max(120).optional(),
  academicYear: z.string().trim().max(40).optional(),
  avatarUrl: z.string().max(500).optional(),
  goals: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
  availability: z
    .object({
      dailyHours: z.number().min(0.5).max(16),
      preferredTiming: z.enum(['morning', 'afternoon', 'evening', 'night', 'flexible']),
      focusLength: z.number().int().min(10).max(90),
    })
    .optional(),
  firstGoals: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        category: z
          .enum(['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'])
          .optional()
          .default('Academics'),
        estimatedMinutes: z.number().int().min(5).max(240).optional().default(30),
      })
    )
    .max(5)
    .optional(),
  worldTheme: z.string().trim().min(2).max(60).optional(),
  worldName: z.string().trim().min(2).max(80).optional(),
  onboardingCompleted: z.boolean().optional(),
  tutorialCompleted: z.boolean().optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required').max(160),
  description: z.string().trim().max(1000).optional().default(''),
  category: z
    .enum(['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'])
    .default('Academics'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  dueDate: z.string().or(z.date()).optional(),
  estimatedMinutes: z.number().int().min(5).max(480).default(30),
  isRecurring: z.boolean().optional().default(false),
  recurrencePattern: z
    .enum(['none', 'daily', 'weekdays', 'weekly'])
    .optional()
    .default('none'),
  isProjectMilestone: z.boolean().optional().default(false),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  status: z.enum(['pending', 'completed', 'missed']).optional(),
});

export const startFocusSchema = z.object({
  taskId: z.string().optional(),
  title: z.string().trim().min(2, 'Session title is required').max(160),
  category: z
    .enum(['Academics', 'DSA', 'Development', 'Aptitude', 'Projects', 'Personal'])
    .default('Academics'),
  plannedMinutes: z.number().int().min(1).max(180),
});

export const purchaseSchema = z.object({
  itemSlug: z.string().min(1, 'Item slug is required'),
  quantity: z.number().int().min(1).max(20).default(1),
  idempotencyKey: z.string().min(6).max(120).optional(),
});

export const placeInventorySchema = z.object({
  x: z.number().int().min(0).max(35),
  y: z.number().int().min(0).max(35),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional().default(0),
});

export const updateWorldLayoutSchema = z.object({
  worldName: z.string().trim().min(2).max(80).optional(),
  objects: z.array(
    z.object({
      id: z.string().min(1),
      x: z.number().int().min(0).max(35),
      y: z.number().int().min(0).max(35),
      rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
    })
  ),
});

export const mentorChatSchema = z.object({
  message: z.string().trim().min(2, 'Message cannot be empty').max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  avatarUrl: z.string().max(500).optional(),
  college: z.string().trim().max(140).optional(),
  course: z.string().trim().max(120).optional(),
  academicYear: z.string().trim().max(40).optional(),
  goals: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
  availability: z
    .object({
      dailyHours: z.number().min(0.5).max(16),
      preferredTiming: z.enum(['morning', 'afternoon', 'evening', 'night', 'flexible']),
      focusLength: z.number().int().min(10).max(90),
    })
    .optional(),
  notificationSettings: z
    .object({
      dailyReminders: z.boolean(),
      focusAlerts: z.boolean(),
      recoveryPrompts: z.boolean(),
      mentorDigest: z.boolean(),
    })
    .optional(),
  themePreference: z.enum(['warm-cream', 'sage-mist']).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must include a letter')
      .regex(/[0-9]/, 'Password must include a number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
