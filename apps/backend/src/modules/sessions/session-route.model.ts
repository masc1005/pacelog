import mongoose, { Document, Schema } from 'mongoose';
import {
  GPS_SOURCES,
  type GpsRouteStreamPoint,
  type GpsRouteSummary,
} from '@pacelog/shared';

export interface ISessionRouteDocument extends Document {
  userId: string;
  sessionId: string;
  summary?: GpsRouteSummary;
  stream: GpsRouteStreamPoint[];
  createdAt: Date;
  updatedAt: Date;
}

const routeBoundsSchema = new Schema(
  {
    minLat: { type: Number, required: true },
    maxLat: { type: Number, required: true },
    minLng: { type: Number, required: true },
    maxLng: { type: Number, required: true },
  },
  { _id: false }
);

export const gpsRouteSummarySubSchema = new Schema<GpsRouteSummary>(
  {
    source: { type: String, enum: GPS_SOURCES, required: true },
    encodedPolyline: { type: String, required: true, maxlength: 12000 },
    bounds: { type: routeBoundsSchema, required: true },
    totalDistanceMeters: { type: Number, required: true, min: 0 },
    movingDurationSeconds: { type: Number, required: true, min: 0 },
    elapsedDurationSeconds: { type: Number, required: true, min: 0 },
    elevationGainMeters: { type: Number, required: true, min: 0 },
    elevationLossMeters: { type: Number, required: true, min: 0 },
    maxSpeedMs: { type: Number, min: 0, default: null },
    avgSpeedMs: { type: Number, min: 0, default: null },
    pointsCount: { type: Number, required: true, min: 0 },
    hasBackgroundGaps: { type: Boolean, required: true, default: false },
  },
  { _id: false }
);

const gpsRouteStreamPointSchema = new Schema<GpsRouteStreamPoint>(
  {
    elapsedSec: { type: Number, required: true, min: 0 },
    distanceM: { type: Number, required: true, min: 0 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    eleM: { type: Number, default: null },
    speedMs: { type: Number, default: null },
    hrBpm: { type: Number, default: null },
    isGap: { type: Boolean, default: undefined },
  },
  { _id: false }
);

const sessionRouteSchema = new Schema<ISessionRouteDocument>(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
    },
    summary: {
      type: gpsRouteSummarySubSchema,
      required: false,
      default: undefined,
    },
    stream: {
      type: [gpsRouteStreamPointSchema],
      required: true,
      default: [],
    },
  },
  {
    collection: 'session_routes',
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: any) => {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Índice único composto multi-tenant: 1 rota por sessão por atleta
sessionRouteSchema.index({ userId: 1, sessionId: 1 }, { unique: true });

export const SessionRouteModel = mongoose.model<ISessionRouteDocument>(
  'SessionRoute',
  sessionRouteSchema
);
