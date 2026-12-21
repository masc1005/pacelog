import mongoose, { Schema, type Document } from 'mongoose';
import {
  LOAD_UNITS,
  STRENGTH_SET_TYPES,
  EXERCISE_ENTRY_ROLES,
  STIMULUS_GOALS,
} from '@pacelog/shared';
import type { StrengthRoutineExerciseTemplate } from '@pacelog/shared';

export interface IStrengthRoutineDocument extends Document {
  userId: string;
  routinePlanId?: string | null;
  code?: string;
  name: string;
  description?: string;
  estimatedMinutes?: number;
  preferredWeekdays?: number[];
  exercises: StrengthRoutineExerciseTemplate[];
  lastUsedAt?: Date;
  lastExecutedAt?: Date | null;
  timesCompleted?: number;
  createdAt: Date;
  updatedAt: Date;
}

const RoutineSetTemplateSchema = new Schema(
  {
    setNumber: { type: Number, required: true, min: 1 },
    type: { type: String, enum: STRENGTH_SET_TYPES, default: 'working' },
    reps: { type: Number, min: 1 },
    targetRepsMin: { type: Number, min: 1 },
    targetRepsMax: { type: Number, min: 1 },
    load: { type: Number, min: 0 },
    loadUnit: { type: String, enum: LOAD_UNITS, default: 'kg' },
    targetRpe: { type: Number, min: 1, max: 10 },
    restSeconds: { type: Number, min: 0 },
  },
  { _id: false }
);

const RoutineExerciseTemplateSchema = new Schema(
  {
    exerciseKey: { type: String, required: true },
    exerciseNameSnapshot: { type: String, required: true },
    primaryMuscleGroup: { type: String },
    equipment: { type: String },
    order: { type: Number, required: true, min: 0 },
    role: { type: String, enum: EXERCISE_ENTRY_ROLES, default: 'primary' },
    stimulusGoal: { type: String, enum: STIMULUS_GOALS },
    defaultRestSeconds: { type: Number, min: 15, max: 600 },
    notes: { type: String },
    sets: { type: [RoutineSetTemplateSchema], default: [] },
  },
  { _id: false }
);

const StrengthRoutineSchema = new Schema<IStrengthRoutineDocument>(
  {
    userId: { type: String, required: true, index: true },
    routinePlanId: { type: String, default: null, index: true },
    code: { type: String, trim: true, maxlength: 4 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300 },
    estimatedMinutes: { type: Number, min: 5, max: 300 },
    preferredWeekdays: { type: [Number], default: [] },
    exercises: { type: [RoutineExerciseTemplateSchema], default: [] },
    lastUsedAt: { type: Date },
    lastExecutedAt: { type: Date, default: null },
    timesCompleted: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc: any, ret: any) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

StrengthRoutineSchema.index({ userId: 1, updatedAt: -1 });

export const StrengthRoutineModel = mongoose.model<IStrengthRoutineDocument>(
  'StrengthRoutine',
  StrengthRoutineSchema
);
