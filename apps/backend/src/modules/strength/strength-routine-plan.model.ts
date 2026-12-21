import mongoose, { Schema, type Document } from 'mongoose';
import {
  ROUTINE_GOALS,
  ROUTINE_SPLIT_TYPES,
  type RoutineGoal,
  type RoutineSplitType,
} from '@pacelog/shared';

export interface IStrengthRoutinePlanDocument extends Document {
  userId: string;
  name: string;
  description?: string;
  splitType: RoutineSplitType;
  goal?: RoutineGoal;
  isActive: boolean;
  archived: boolean;
  templateOrder: string[];
  lastCompletedTemplateId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const StrengthRoutinePlanSchema = new Schema<IStrengthRoutinePlanDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200 },
    splitType: {
      type: String,
      enum: ROUTINE_SPLIT_TYPES,
      required: true,
      default: 'custom',
    },
    goal: { type: String, enum: ROUTINE_GOALS },
    isActive: { type: Boolean, required: true, default: false },
    archived: { type: Boolean, required: true, default: false },
    templateOrder: { type: [String], default: [] },
    lastCompletedTemplateId: { type: String, default: null },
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

StrengthRoutinePlanSchema.index({ userId: 1, isActive: -1, updatedAt: -1 });

export const StrengthRoutinePlanModel = mongoose.model<IStrengthRoutinePlanDocument>(
  'StrengthRoutinePlan',
  StrengthRoutinePlanSchema
);
