import { apiClient } from '../lib/api';
import { invalidateSwrByPrefix } from '../lib/swrCache';
import type {
  WeeklyScheduleDTO,
  UpdateWeeklyScheduleDayInput,
  UpdateWeeklyScheduleInput,
  GenerateAIScheduleInput,
  GeneratedWeeklyScheduleDTO,
} from '@pacelog/shared';

const BASE = '/api/schedule';

export const scheduleApi = {
  getSchedule: () => apiClient<WeeklyScheduleDTO>(BASE),

  updateDay: async (input: UpdateWeeklyScheduleDayInput) => {
    const updated = await apiClient<WeeklyScheduleDTO>(`${BASE}/day`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    invalidateSwrByPrefix('schedule:');
    return updated;
  },

  updateSchedule: async (input: UpdateWeeklyScheduleInput) => {
    const updated = await apiClient<WeeklyScheduleDTO>(BASE, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    invalidateSwrByPrefix('schedule:');
    return updated;
  },

  activateDeload: async () => {
    const updated = await apiClient<WeeklyScheduleDTO>(`${BASE}/deload`, {
      method: 'POST',
    });
    invalidateSwrByPrefix('schedule:');
    return updated;
  },

  generateWithAI: (input: GenerateAIScheduleInput) =>
    apiClient<GeneratedWeeklyScheduleDTO>(`${BASE}/ai-generate`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
