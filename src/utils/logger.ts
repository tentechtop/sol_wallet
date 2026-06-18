export function logInfo(message: string, fields: Record<string, unknown> = {}): void {
  console.info(JSON.stringify({ level: "info", message, ...fields }));
}

export function logError(message: string, error: unknown, fields: Record<string, unknown> = {}): void {
  const errorMessage = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ level: "error", message, error: errorMessage, ...fields }));
}
