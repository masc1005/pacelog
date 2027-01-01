import type { Request, Response, NextFunction } from 'express';

const FORBIDDEN_PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isDangerousKey(key: string): boolean {
  return key.startsWith('$') || key.includes('.') || FORBIDDEN_PROTOTYPE_KEYS.has(key);
}

/**
 * Remove recursivamente chaves perigosas para NoSQL injection (`$...`, `a.b`)
 * e prototype pollution (`__proto__`, `constructor`, `prototype`) de objetos de entrada.
 */
export function sanitizeValue<T>(value: T, depth = 0): T {
  if (depth > 20 || value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = sanitizeValue(value[i], depth + 1);
    }
    return value;
  }

  if (value instanceof Date || Buffer.isBuffer(value)) {
    return value;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (isDangerousKey(key)) {
      delete record[key];
      continue;
    }
    record[key] = sanitizeValue(record[key], depth + 1);
  }
  return value;
}

export function sanitizeInput(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeValue(req.params);
  }
  next();
}
