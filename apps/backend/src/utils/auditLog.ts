import type { Request } from 'express';
import { logger } from './logger.js';

export type AuditEvent =
  | 'account.delete'
  | 'backup.export'
  | 'backup.import'
  | 'session.delete'
  | 'strength_session.delete';

export interface AuditLogInput {
  userId: string;
  req?: Request;
  resourceId?: string;
  metadata?: Record<string, unknown>;
}

export function extractClientIp(req?: Request): string | undefined {
  if (!req) return undefined;
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim();
  }
  return req.ip || undefined;
}

export function auditLog(event: AuditEvent, input: AuditLogInput): void {
  const userAgentRaw = input.req?.headers?.['user-agent'];
  const userAgent =
    typeof userAgentRaw === 'string' ? userAgentRaw.slice(0, 160) : undefined;

  const entry: Record<string, unknown> = {
    event,
    userId: input.userId,
    ip: extractClientIp(input.req),
    userAgent,
  };

  if (input.resourceId) {
    entry.resourceId = input.resourceId;
  }

  if (input.metadata) {
    entry.metadata = input.metadata;
  }

  logger.info('[AUDIT]', entry);
}
