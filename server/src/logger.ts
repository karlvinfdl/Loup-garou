// Journal minimal du serveur (sur la sortie d'erreur, pour ne pas polluer la sortie normale).

type Level = 'info' | 'warn' | 'error';

function write(level: Level, message: string, detail?: unknown): void {
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}`;
  if (detail === undefined) {
    process.stderr.write(`${line}\n`);
    return;
  }
  const text = detail instanceof Error ? (detail.stack ?? detail.message) : JSON.stringify(detail);
  process.stderr.write(`${line} ${text}\n`);
}

export const logger = {
  info: (message: string, detail?: unknown) => write('info', message, detail),
  warn: (message: string, detail?: unknown) => write('warn', message, detail),
  error: (message: string, detail?: unknown) => write('error', message, detail),
};
