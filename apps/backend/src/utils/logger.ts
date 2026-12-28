type LogLevel = 'info' | 'warn' | 'error' | 'debug';

function serializeError(err: Error): Record<string, unknown> {
  const anyErr = err as Error & {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    error?: unknown;
  };
  const payload: Record<string, unknown> = {
    name: err.name,
    message: err.message,
  };
  if (anyErr.status !== undefined) payload.status = anyErr.status;
  if (anyErr.statusCode !== undefined) payload.statusCode = anyErr.statusCode;
  if (anyErr.code !== undefined) payload.code = anyErr.code;
  if (anyErr.error !== undefined) payload.error = anyErr.error;
  return payload;
}

function serializeMeta(meta: unknown): string {
  if (meta === undefined || meta === null) return '';
  if (meta instanceof Error) {
    return ` ${JSON.stringify(serializeError(meta))}`;
  }
  if (typeof meta === 'object') {
    try {
      return ` ${JSON.stringify(meta, (_key, value) =>
        value instanceof Error ? serializeError(value) : value
      )}`;
    } catch {
      return ` ${String(meta)}`;
    }
  }
  return ` ${String(meta)}`;
}

function formatMessage(level: LogLevel, message: string, meta?: any): string {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${serializeMeta(meta)}`;
}

export const logger = {
  info(message: string, meta?: any) {
    console.log(formatMessage('info', message, meta));
  },
  warn(message: string, meta?: any) {
    console.warn(formatMessage('warn', message, meta));
  },
  error(message: string, meta?: any) {
    console.error(formatMessage('error', message, meta));
  },
  debug(message: string, meta?: any) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(formatMessage('debug', message, meta));
    }
  },
};
