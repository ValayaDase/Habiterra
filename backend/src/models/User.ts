import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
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
  notificationSettings: {
    dailyReminders: boolean;
    focusAlerts: boolean;
    recoveryPrompts: boolean;
    mentorDigest: boolean;
  };
  themePreference: 'warm-cream' | 'sage-mist';
  resetPasswordTokenHash?: string;
  resetPasswordExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, select: false },
    googleId: { type: String, sparse: true, index: true },
    avatarUrl: { type: String, default: '/assets/profiles/profile1.png' },
    college: { type: String, default: '', trim: true, maxlength: 140 },
    course: { type: String, default: '', trim: true, maxlength: 120 },
    academicYear: { type: String, default: '', trim: true, maxlength: 40 },
    goals: { type: [String], default: [] },
    availability: {
      dailyHours: { type: Number, default: 3, min: 0.5, max: 16 },
      preferredTiming: {
        type: String,
        enum: ['morning', 'afternoon', 'evening', 'night', 'flexible'],
        default: 'evening',
      },
      focusLength: { type: Number, default: 25, min: 10, max: 90 },
    },
    onboardingCompleted: { type: Boolean, default: false },
    onboardingStep: { type: Number, default: 1, min: 1, max: 8 },
    tutorialCompleted: { type: Boolean, default: false },
    worldTheme: { type: String, default: 'cozy-fantasy-island' },
    notificationSettings: {
      dailyReminders: { type: Boolean, default: true },
      focusAlerts: { type: Boolean, default: true },
      recoveryPrompts: { type: Boolean, default: true },
      mentorDigest: { type: Boolean, default: true },
    },
    themePreference: {
      type: String,
      enum: ['warm-cream', 'sage-mist'],
      default: 'warm-cream',
    },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpiresAt: { type: Date, select: false },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
