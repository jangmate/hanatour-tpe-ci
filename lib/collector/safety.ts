import { COLLECT_SAFETY_CONFIG } from "@/lib/constants";

export type CircuitBreakerReason =
  | "HTTP_403"
  | "HTTP_429"
  | "INVALID_JSON"
  | "HTTP_ERROR"
  | "NETWORK_ERROR"
  | "NOT_CONFIGURED";

export class CircuitBreakerError extends Error {
  readonly reason: CircuitBreakerReason;
  readonly statusCode?: number;
  readonly url?: string;

  constructor(
    reason: CircuitBreakerReason,
    message: string,
    options?: { statusCode?: number; url?: string },
  ) {
    super(message);
    this.name = "CircuitBreakerError";
    this.reason = reason;
    this.statusCode = options?.statusCode;
    this.url = options?.url;
  }
}

export function isCircuitBreakerError(
  error: unknown,
): error is CircuitBreakerError {
  return error instanceof CircuitBreakerError;
}

export function getRandomJitterMs(
  minMs: number = COLLECT_SAFETY_CONFIG.MIN_DELAY_MS,
  maxMs: number = COLLECT_SAFETY_CONFIG.MAX_DELAY_MS,
): number {
  const safeMin = Math.max(0, Math.floor(minMs));
  const safeMax = Math.max(safeMin, Math.floor(maxMs));
  return safeMin + Math.floor(Math.random() * (safeMax - safeMin + 1));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function waitJitterDelay(
  minMs: number = COLLECT_SAFETY_CONFIG.MIN_DELAY_MS,
  maxMs: number = COLLECT_SAFETY_CONFIG.MAX_DELAY_MS,
): Promise<number> {
  const delayMs = getRandomJitterMs(minMs, maxMs);
  await sleep(delayMs);
  return delayMs;
}

export function getConfiguredTtlMinutes(): number {
  const raw = process.env.COLLECT_TTL_MINUTES?.trim();
  if (!raw) {
    return COLLECT_SAFETY_CONFIG.DEFAULT_TTL_MINUTES;
  }
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return COLLECT_SAFETY_CONFIG.DEFAULT_TTL_MINUTES;
  }
  return parsed;
}

export interface TtlCheckResult {
  withinTtl: boolean;
  ageMinutes: number | null;
  remainingMinutes: number;
}

export function isWithinTtl(
  isoTimestamp: string | null | undefined,
  ttlMinutes: number,
  now: Date = new Date(),
): TtlCheckResult {
  if (!isoTimestamp) {
    return {
      withinTtl: false,
      ageMinutes: null,
      remainingMinutes: 0,
    };
  }

  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return {
      withinTtl: false,
      ageMinutes: null,
      remainingMinutes: 0,
    };
  }

  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  const ageMinutes = Math.floor(diffMs / 60000);
  const ttlMs = ttlMinutes * 60 * 1000;

  if (diffMs < ttlMs) {
    const remainingMinutes = Math.max(
      1,
      Math.ceil((ttlMs - diffMs) / 60000),
    );
    return {
      withinTtl: true,
      ageMinutes,
      remainingMinutes,
    };
  }

  return {
    withinTtl: false,
    ageMinutes,
    remainingMinutes: 0,
  };
}

const DEFAULT_BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
  Referer: "https://www.hanatour.com/",
};

/**
 * Circuit Breaker가 내장된 단일 요청 JSON fetch (자동 재시도 없음).
 * - HTTP 403 / 429 즉시 중단
 * - 비정상 HTTP 상태 즉시 중단
 * - 정상 JSON 파싱 실패(HTML 차단/캡차 페이지 등) 즉시 중단
 */
export async function safeFetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;

  try {
    const mergedHeaders = new Headers(DEFAULT_BROWSER_HEADERS);
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => {
        mergedHeaders.set(key, value);
      });
    }

    response = await fetch(url, {
      ...init,
      headers: mergedHeaders,
      cache: "no-store",
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new CircuitBreakerError(
      "NETWORK_ERROR",
      `네트워크 요청 실패로 수집을 중단했습니다 (${detail})`,
      { url },
    );
  }

  if (response.status === 403) {
    throw new CircuitBreakerError(
      "HTTP_403",
      "HTTP 403 Forbidden 응답이 감지되어 즉시 수집을 중단했습니다. (접근 차단 또는 WAF 의심)",
      { statusCode: 403, url },
    );
  }

  if (response.status === 429) {
    throw new CircuitBreakerError(
      "HTTP_429",
      "HTTP 429 Too Many Requests 응답이 감지되어 즉시 수집을 중단했습니다. (요청 빈도 제한)",
      { statusCode: 429, url },
    );
  }

  if (!response.ok) {
    throw new CircuitBreakerError(
      "HTTP_ERROR",
      `비정상 HTTP 상태(${response.status}) 응답으로 수집을 중단했습니다.`,
      { statusCode: response.status, url },
    );
  }

  const rawText = await response.text();
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new CircuitBreakerError(
      "INVALID_JSON",
      "응답이 정상 JSON 형식이 아니어서(HTML 차단/캡차 페이지 의심) 즉시 수집을 중단했습니다.",
      { statusCode: response.status, url },
    );
  }
}
