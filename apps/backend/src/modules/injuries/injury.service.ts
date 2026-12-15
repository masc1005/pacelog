import mongoose from 'mongoose';
import type { CreateInjuryInput, UpdateInjuryInput, InjuryStatus } from '@pacelog/shared';
import type { OnboardingInitialInjuryInput } from '@pacelog/shared';
import { InjuryModel } from './injury.model.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { HttpError } from '../../utils/httpError.js';
import { invalidateUserProgressCache } from '../progress/progress.cache.js';

export class InjuryService {
  async list(userId: string, status?: InjuryStatus) {
    const filter = status ? scopedFilter(userId, { status }) : scopedFilter(userId);
    const injuries = await InjuryModel.find(filter).sort({ updatedAt: -1 }).lean();
    return injuries.map((injury: any) => this.serialize(injury));
  }

  async create(userId: string, input: CreateInjuryInput) {
    const now = new Date();
    const injury = await InjuryModel.create({
      userId,
      region: input.region,
      side: input.side,
      severity: input.severity,
      category: input.category,
      notes: input.notes,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : now,
      status: 'active',
      history: [{
        severity: input.severity,
        status: 'active',
        recordedAt: now,
        notes: input.notes,
      }],
    });
    await invalidateUserProgressCache(userId);
    return this.serialize(injury.toJSON());
  }

  async replaceOnboardingEntries(
    userId: string,
    inputs: OnboardingInitialInjuryInput[]
  ): Promise<void> {
    await InjuryModel.deleteMany(scopedFilter(userId, { source: 'onboarding' }));
    if (inputs.length === 0) return;

    const now = new Date();
    await InjuryModel.insertMany(
      inputs.map((input) => {
        const notes = input.notes ?? 'Registrado na calibração inicial do Onboarding';
        return {
          userId,
          source: 'onboarding',
          region: input.region,
          side: input.side ?? 'center',
          severity: input.severity,
          category: input.category ?? 'joint_discomfort',
          notes,
          occurredAt: now,
          status: 'active',
          history: [{ severity: input.severity, status: 'active', recordedAt: now, notes }],
        };
      })
    );
  }

  async update(userId: string, id: string, input: UpdateInjuryInput) {
    if (!mongoose.isValidObjectId(id)) {
      throw new HttpError(404, 'INJURY_NOT_FOUND');
    }
    const injury = await InjuryModel.findOne(scopedFilter(userId, { _id: id }));
    if (!injury) throw new HttpError(404, 'INJURY_NOT_FOUND');

    if (input.severity !== undefined) injury.severity = input.severity;
    if (input.status !== undefined) injury.status = input.status;
    if (input.notes !== undefined) injury.notes = input.notes;
    if (input.resolvedAt !== undefined) {
      injury.resolvedAt = input.resolvedAt ? new Date(input.resolvedAt) : undefined;
    }
    if (input.status === 'resolved' && !injury.resolvedAt) {
      injury.resolvedAt = new Date();
    }

    injury.history.push({
      severity: injury.severity,
      status: injury.status,
      recordedAt: new Date(),
      notes: injury.notes,
    });
    await injury.save();
    await invalidateUserProgressCache(userId);
    return this.serialize(injury.toJSON());
  }

  async remove(userId: string, id: string) {
    if (!mongoose.isValidObjectId(id)) {
      throw new HttpError(404, 'INJURY_NOT_FOUND');
    }
    const deleted = await InjuryModel.findOneAndDelete(scopedFilter(userId, { _id: id }));
    if (!deleted) throw new HttpError(404, 'INJURY_NOT_FOUND');
    await invalidateUserProgressCache(userId);
  }

  private serialize(injury: any) {
    const serialized = { ...injury };
    delete serialized.source;
    return {
      ...serialized,
      id: serialized.id ?? serialized._id?.toString(),
      occurredAt: serialized.occurredAt instanceof Date ? serialized.occurredAt.toISOString() : serialized.occurredAt,
      resolvedAt: serialized.resolvedAt ? new Date(serialized.resolvedAt).toISOString() : null,
      createdAt: serialized.createdAt instanceof Date ? serialized.createdAt.toISOString() : serialized.createdAt,
      updatedAt: serialized.updatedAt instanceof Date ? serialized.updatedAt.toISOString() : serialized.updatedAt,
      history: (serialized.history ?? []).map((point: any) => ({
        ...point,
        recordedAt: point.recordedAt instanceof Date ? point.recordedAt.toISOString() : point.recordedAt,
      })),
    };
  }
}

export const injuryService = new InjuryService();
