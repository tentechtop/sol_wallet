type NumericLike = bigint | number | string | null | undefined;

export function formatGroupedInteger(value: NumericLike): string {
  const normalizedValue = normalizeIntegerString(value);
  if (normalizedValue === null) {
    return "--";
  }

  const negative = normalizedValue.startsWith("-");
  const digits = negative ? normalizedValue.slice(1) : normalizedValue;
  const groupedDigits = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negative ? `-${groupedDigits}` : groupedDigits;
}

export function formatShortValue(value: string, headLength = 8, tailLength = 8): string {
  const trimmedValue = value.trim();
  if (trimmedValue.length <= headLength + tailLength + 3) {
    return trimmedValue;
  }
  return `${trimmedValue.slice(0, headLength)}...${trimmedValue.slice(-tailLength)}`;
}

export function formatRelativeTime(unixMillis: number, nowMillis = Date.now()): string {
  if (!Number.isFinite(unixMillis) || unixMillis <= 0) {
    return "--";
  }

  const deltaMillis = Math.max(0, nowMillis - unixMillis);
  const deltaSeconds = Math.floor(deltaMillis / 1000);
  if (deltaSeconds < 60) {
    return "刚刚";
  }

  const deltaMinutes = Math.floor(deltaSeconds / 60);
  if (deltaMinutes < 60) {
    return `${deltaMinutes} 分钟前`;
  }

  const deltaHours = Math.floor(deltaMinutes / 60);
  if (deltaHours < 24) {
    return `${deltaHours} 小时前`;
  }

  const deltaDays = Math.floor(deltaHours / 24);
  return `${deltaDays} 天前`;
}

export function sumLamports(...values: NumericLike[]): bigint | null {
  let hasValue = false;
  let totalLamports = 0n;

  for (const value of values) {
    const normalizedValue = normalizeIntegerString(value);
    if (normalizedValue === null) {
      continue;
    }
    totalLamports += BigInt(normalizedValue);
    hasValue = true;
  }

  return hasValue ? totalLamports : null;
}

export function formatRpcEndpoint(value: string): string {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return "--";
  }

  try {
    const rpcUrl = new URL(trimmedValue);
    return rpcUrl.port ? `${rpcUrl.hostname}:${rpcUrl.port}` : rpcUrl.hostname;
  } catch {
    return trimmedValue;
  }
}

function normalizeIntegerString(value: NumericLike): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return null;
    }
    return value.toString();
  }

  const trimmedValue = value.trim();
  if (!/^[-]?\d+$/.test(trimmedValue)) {
    return null;
  }
  return trimmedValue;
}
