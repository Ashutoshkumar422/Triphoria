export interface LogFields {
  workflowId?: string;
  supplier?: string;
  statusCode?: number;
  durationMs?: number;
  [key: string]: unknown;
}

function writeLog(level: 'info' | 'warn' | 'error', event: string, fields: LogFields = {}): void {
  if (process.env.NODE_ENV === 'test') {
    return;
  }
  const entry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...fields,
  };
  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export const logger = {
  info: (event: string, fields?: LogFields) => writeLog('info', event, fields),
  warn: (event: string, fields?: LogFields) => writeLog('warn', event, fields),
  error: (event: string, fields?: LogFields) => writeLog('error', event, fields),
};

