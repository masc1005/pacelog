import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { isDangerousKey, sanitizeInput, sanitizeValue } from '../sanitizeInput.js';

describe('sanitizeInput middleware', () => {
  it('identifies NoSQL operator and prototype pollution keys', () => {
    expect(isDangerousKey('$gt')).toBe(true);
    expect(isDangerousKey('$where')).toBe(true);
    expect(isDangerousKey('user.role')).toBe(true);
    expect(isDangerousKey('__proto__')).toBe(true);
    expect(isDangerousKey('constructor')).toBe(true);
    expect(isDangerousKey('prototype')).toBe(true);
    expect(isDangerousKey('distanceMeters')).toBe(false);
    expect(isDangerousKey('sport_slug')).toBe(false);
  });

  it('strips dangerous keys recursively while preserving valid nested values', () => {
    const payload: Record<string, unknown> = {
      email: 'athlete@pacelog.app',
      $ne: null,
      metrics: {
        distanceKm: 10.5,
        $gt: 0,
        'nested.key': 'bad',
      },
      items: [
        { name: 'ok', $where: '1==1' },
        'plain-string',
      ],
    };

    const sanitized = sanitizeValue(payload) as any;
    expect(sanitized.email).toBe('athlete@pacelog.app');
    expect(sanitized.$ne).toBeUndefined();
    expect(sanitized.metrics).toEqual({ distanceKm: 10.5 });
    expect(sanitized.items).toEqual([{ name: 'ok' }, 'plain-string']);
  });

  it('sanitizes req.body, req.query, and req.params and calls next()', () => {
    const req = {
      body: { title: 'Treino', $set: { role: 'admin' } },
      query: { sport: 'running', $regex: '.*' },
      params: { id: 'abc123', 'a.b': 'x' },
    } as unknown as Request;
    const res = {} as Response;
    const next = vi.fn();

    sanitizeInput(req, res, next);

    expect(req.body).toEqual({ title: 'Treino' });
    expect(req.query).toEqual({ sport: 'running' });
    expect(req.params).toEqual({ id: 'abc123' });
    expect(next).toHaveBeenCalledOnce();
  });
});
