import { describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import { auditLog, extractClientIp } from '../auditLog.js';
import { logger } from '../logger.js';

describe('auditLog utility', () => {
  it('prefers cf-connecting-ip over x-forwarded-for and req.ip', () => {
    const req = {
      headers: {
        'cf-connecting-ip': '203.0.113.10',
        'x-forwarded-for': '198.51.100.1, 10.0.0.1',
      },
      ip: '127.0.0.1',
    } as unknown as Request;

    expect(extractClientIp(req)).toBe('203.0.113.10');
  });

  it('falls back to first x-forwarded-for IP when cf-connecting-ip is absent', () => {
    const req = {
      headers: { 'x-forwarded-for': '198.51.100.2, 10.0.0.1' },
      ip: '127.0.0.1',
    } as unknown as Request;

    expect(extractClientIp(req)).toBe('198.51.100.2');
  });

  it('logs structured audit entry with event, userId, ip, and resourceId', () => {
    const spy = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const req = {
      headers: {
        'cf-connecting-ip': '203.0.113.42',
        'user-agent': 'PaceLog-PWA/1.0',
      },
    } as unknown as Request;

    auditLog('session.delete', {
      userId: 'user-123',
      req,
      resourceId: 'sess-456',
    });

    expect(spy).toHaveBeenCalledWith('[AUDIT]', {
      event: 'session.delete',
      userId: 'user-123',
      ip: '203.0.113.42',
      userAgent: 'PaceLog-PWA/1.0',
      resourceId: 'sess-456',
    });
    spy.mockRestore();
  });
});
