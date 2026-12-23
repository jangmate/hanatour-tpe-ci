import {
  HANATOUR_MASTER_CODES,
  MODETOUR_MASTER_CODES,
  YBTOUR_MASTER_CODES,
  parseTargetMonthMeta,
  type ProviderCode,
  type TargetMonthMeta,
} from "@/lib/constants";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type {
  CollectLogStatus,
  MasterProductInsert,
  TargetMonth,
} from "@/lib/types";
import {
  type AdapterMode,
  createHanatourAdapter,
  type HanatourAdapter,
  resolveAdapterMode,
} from "./hanatourAdapter";
import { LiveModetourAdapter } from "./modetourAdapter";
import { LiveYbtourAdapter } from "./ybtourAdapter";
import {
  getConfiguredTtlMinutes,
  isCircuitBreakerError,
  isWithinTtl,
  waitJitterDelay,
} from "./safety";

export type CollectProviderOption = "all" | ProviderCode;

export interface SafeCollectOptions {
  targetMonth: TargetMonth;
  masterCode?: string;
  provider?: CollectProviderOption;
  force?: boolean;
  mode?: AdapterMode;
  dryRun?: boolean;
  trigger?: "api" | "cli";
  onProgress?: (message: string) => void;
}

export interface SafeCollectResult {
  ok: boolean;
  status: "success" | "skipped" | "blocked" | "error";
  mode: AdapterMode;
  provider: CollectProviderOption;
  targetMonth: TargetMonth;
  masterCode: string | null;
  fetchedMasters: number;
  fetchedPackages: number;
  skippedMasters: string[];
  totalDelayMs: number;
  durationMs: number;
  ttlMinutes: number;
  remainingTtlMinutes?: number;
  message: string;
  errorCode?: string;
}

export function isValidTargetMonth(value: string): value is TargetMonth {
  return parseTargetMonthMeta(value) !== null;
}

export function getTargetMonthMeta(
  targetMonth: TargetMonth,
): TargetMonthMeta | undefined {
  return parseTargetMonthMeta(targetMonth) ?? undefined;
}

async function writeCollectLog(params: {
  supabase: ReturnType<typeof createSupabaseAdminClient>;
  targetMonth: TargetMonth;
  masterCode: string | null;
  status: CollectLogStatus;
  fetchedCount: number;
  message: string;
}): Promise<void> {
  const { error } = await params.supabase.from("collect_logs").insert({
    target_month: params.targetMonth,
    master_code: params.masterCode,
    status: params.status,
    fetched_count: params.fetchedCount,
    message: params.message,
  });

  if (error) {
    console.error(`[collect_logs 기록 실패] ${error.message}`);
  }
}

async function refreshMasterMinPrice(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  masterCode: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("daily_packages")
    .select("price, booking_status")
    .eq("master_code", masterCode);

  if (error || !data || data.length === 0) {
    return;
  }

  const openRows = data.filter((row) => !row.booking_status.includes("마감"));
  const pool = openRows.length > 0 ? openRows : data;
  const minPrice = Math.min(...pool.map((row) => row.price));

  await supabase
    .from("master_products")
    .update({ min_price: minPrice })
    .eq("master_code", masterCode);
}

function buildAdaptersForRun(
  mode: AdapterMode,
  provider: CollectProviderOption,
  requestedMaster: string | null,
): Array<{ provider: ProviderCode; adapter: HanatourAdapter }> {
  if (mode === "mock") {
    return [{ provider: "hanatour", adapter: createHanatourAdapter("mock") }];
  }

  if (requestedMaster) {
    if (requestedMaster.startsWith("MODE-")) {
      return [{ provider: "modetour", adapter: new LiveModetourAdapter() }];
    }
    if (requestedMaster.startsWith("YB-")) {
      return [{ provider: "ybtour", adapter: new LiveYbtourAdapter() }];
    }
    return [{ provider: "hanatour", adapter: createHanatourAdapter("live") }];
  }

  const list: Array<{ provider: ProviderCode; adapter: HanatourAdapter }> = [];
  if (provider === "all" || provider === "hanatour") {
    list.push({
      provider: "hanatour",
      adapter: createHanatourAdapter("live"),
    });
  }
  if (provider === "all" || provider === "modetour") {
    list.push({
      provider: "modetour",
      adapter: new LiveModetourAdapter(),
    });
  }
  if (provider === "all" || provider === "ybtour") {
    list.push({
      provider: "ybtour",
      adapter: new LiveYbtourAdapter(),
    });
  }
  return list;
}

export async function runSafeCollect(
  options: SafeCollectOptions,
): Promise<SafeCollectResult> {
  const startedAt = Date.now();
  const trigger = options.trigger ?? "api";
  const force = Boolean(options.force);
  const dryRun = Boolean(options.dryRun);
  const requestedMaster = options.masterCode?.trim() || null;
  const provider: CollectProviderOption = options.provider ?? "all";
  const mode = resolveAdapterMode(options.mode);
  const ttlMinutes = getConfiguredTtlMinutes();
  const logProgress = options.onProgress ?? (() => {});

  const monthMeta = getTargetMonthMeta(options.targetMonth);
  if (!monthMeta) {
    return {
      ok: false,
      status: "error",
      mode,
      provider,
      targetMonth: options.targetMonth,
      masterCode: requestedMaster,
      fetchedMasters: 0,
      fetchedPackages: 0,
      skippedMasters: [],
      totalDelayMs: 0,
      durationMs: Date.now() - startedAt,
      ttlMinutes,
      message: `지원하지 않는 조회 월(${options.targetMonth})입니다. YYYYMM 형식의 유효한 월 코드(예: 202612)를 지정해 주세요.`,
      errorCode: "INVALID_MONTH",
    };
  }

  const supabase = dryRun ? null : createSupabaseAdminClient();

  const expectedMasterCodes: string[] = requestedMaster
    ? [requestedMaster]
    : mode === "mock"
      ? []
      : [
          ...(provider === "all" || provider === "hanatour"
            ? HANATOUR_MASTER_CODES
            : []),
          ...(provider === "all" || provider === "modetour"
            ? MODETOUR_MASTER_CODES
            : []),
          ...(provider === "all" || provider === "ybtour"
            ? YBTOUR_MASTER_CODES
            : []),
        ];

  const masterTtlMap = new Map<
    string,
    { withinTtl: boolean; ageMinutes: number | null; remainingMinutes: number }
  >();

  // 1. 스마트 TTL 중복 방지 검사: 대상 상품 모두 해당 월 데이터가 TTL 이내일 때만 전체 스킵
  if (supabase && !force && expectedMasterCodes.length > 0) {
    const { data: recentDailyRows, error: ttlCheckError } = await supabase
      .from("daily_packages")
      .select("master_code, updated_at")
      .in("master_code", expectedMasterCodes)
      .gte("departure_date", monthMeta.startDate)
      .lte("departure_date", monthMeta.endDate)
      .order("updated_at", { ascending: false });

    if (ttlCheckError) {
      return {
        ok: false,
        status: "error",
        mode,
        provider,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        fetchedMasters: 0,
        fetchedPackages: 0,
        skippedMasters: [],
        totalDelayMs: 0,
        durationMs: Date.now() - startedAt,
        ttlMinutes,
        message: `수집 이력 TTL 확인 실패: ${ttlCheckError.message}`,
        errorCode: "DB_ERROR",
      };
    }

    const latestByMaster = new Map<string, string>();
    for (const row of recentDailyRows ?? []) {
      if (!latestByMaster.has(row.master_code)) {
        latestByMaster.set(row.master_code, row.updated_at);
      }
    }

    for (const code of expectedMasterCodes) {
      masterTtlMap.set(
        code,
        isWithinTtl(latestByMaster.get(code) ?? null, ttlMinutes),
      );
    }

    const allWithinTtl = expectedMasterCodes.every(
      (code) => masterTtlMap.get(code)?.withinTtl === true,
    );

    if (allWithinTtl) {
      const ages = expectedMasterCodes
        .map((c) => masterTtlMap.get(c)?.ageMinutes ?? 0)
        .filter((v) => v >= 0);
      const remainings = expectedMasterCodes.map(
        (c) => masterTtlMap.get(c)?.remainingMinutes ?? 1,
      );
      const maxAge = ages.length > 0 ? Math.max(...ages) : 0;
      const minRemaining = remainings.length > 0 ? Math.min(...remainings) : 1;

      const targetLabel = requestedMaster
        ? `${monthMeta.label} / ${requestedMaster}`
        : `${monthMeta.label} (${expectedMasterCodes.length}종 모두)`;
      const msg = `${targetLabel} 항목은 최근(${maxAge}분 전) 수집되어 TTL(${ttlMinutes}분) 이내입니다. 요청을 건너뛰었습니다. (약 ${minRemaining}분 후 또는 강제 갱신 가능)`;
      logProgress(`[TTL 스킵] ${msg}`);
      return {
        ok: true,
        status: "skipped",
        mode,
        provider,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        fetchedMasters: 0,
        fetchedPackages: 0,
        skippedMasters: [...expectedMasterCodes],
        totalDelayMs: 0,
        durationMs: Date.now() - startedAt,
        ttlMinutes,
        remainingTtlMinutes: minRemaining,
        message: msg,
      };
    }
  }

  let totalDelayMs = 0;
  let fetchedMastersCount = 0;
  let fetchedPackagesCount = 0;
  const skippedMasters: string[] = [];

  try {
    logProgress(
      `[수집 시작] 대상: ${monthMeta.label}${requestedMaster ? ` (${requestedMaster})` : ""} | 제공자: ${provider} | 모드: ${mode} | 동시성: 1${force ? " | 강제갱신" : ""}${dryRun ? " | DRY-RUN" : ""}`,
    );

    const adapters = buildAdaptersForRun(mode, provider, requestedMaster);
    const workQueue: Array<{
      provider: ProviderCode;
      adapter: HanatourAdapter;
      master: MasterProductInsert;
    }> = [];

    // 2. 제공자별 대표상품 목록 순차 조회 (이미 TTL 이내인 제공자는 외부 목록 호출도 생략)
    for (const entry of adapters) {
      if (supabase && !force && !requestedMaster && mode === "live") {
        const providerCodes =
          entry.provider === "modetour"
            ? MODETOUR_MASTER_CODES
            : entry.provider === "ybtour"
              ? YBTOUR_MASTER_CODES
              : HANATOUR_MASTER_CODES;
        const providerAllFresh = providerCodes.every(
          (code) => masterTtlMap.get(code)?.withinTtl === true,
        );
        if (providerAllFresh) {
          skippedMasters.push(...providerCodes);
          logProgress(
            `-> [${entry.provider}] ${providerCodes.length}종 모두 TTL(${ttlMinutes}분) 이내로 스킵`,
          );
          continue;
        }
      }

      const rawMasters = await entry.adapter.fetchMasterProducts({
        targetMonth: options.targetMonth,
        startDate: monthMeta.startDate,
        endDate: monthMeta.endDate,
      });

      const selected = requestedMaster
        ? rawMasters.filter((m) => m.master_code === requestedMaster)
        : rawMasters;

      if (selected.length === 0) {
        continue;
      }

      if (supabase) {
        const { error: masterUpsertError } = await supabase
          .from("master_products")
          .upsert(selected, { onConflict: "master_code" });

        if (masterUpsertError) {
          throw new Error(
            `master_products Upsert 실패(${entry.provider}): ${masterUpsertError.message}`,
          );
        }
      }

      for (const master of selected) {
        workQueue.push({
          provider: entry.provider,
          adapter: entry.adapter,
          master,
        });
      }

      logProgress(
        `-> [${entry.provider}] 대표상품 ${selected.length}건 확인 완료`,
      );
    }

    if (workQueue.length === 0 && skippedMasters.length > 0) {
      const msg = `${monthMeta.label} 모든 상품(${skippedMasters.length}종)이 TTL(${ttlMinutes}분) 이내로 건너뛰어졌습니다.`;
      logProgress(`[TTL 스킵] ${msg}`);
      return {
        ok: true,
        status: "skipped",
        mode,
        provider,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        fetchedMasters: 0,
        fetchedPackages: 0,
        skippedMasters,
        totalDelayMs: 0,
        durationMs: Date.now() - startedAt,
        ttlMinutes,
        message: msg,
      };
    }

    if (workQueue.length === 0) {
      const msg = requestedMaster
        ? `대표상품 코드(${requestedMaster})를 찾을 수 없습니다.`
        : `${monthMeta.label} 대표상품 목록이 비어 있습니다.`;

      if (supabase) {
        await writeCollectLog({
          supabase,
          targetMonth: options.targetMonth,
          masterCode: requestedMaster,
          status: "error",
          fetchedCount: 0,
          message: `[${trigger.toUpperCase()}][${mode}] ${msg}`,
        });
      }

      return {
        ok: false,
        status: "error",
        mode,
        provider,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        fetchedMasters: 0,
        fetchedPackages: 0,
        skippedMasters: [],
        totalDelayMs,
        durationMs: Date.now() - startedAt,
        ttlMinutes,
        message: msg,
        errorCode: "MASTER_NOT_FOUND",
      };
    }

    fetchedMastersCount = workQueue.length;

    // 3. 대표상품별 순차 수집 (동시성 1 고정 + 랜덤 Jitter + 개별 TTL 체크)
    for (let index = 0; index < workQueue.length; index += 1) {
      const { provider: itemProvider, adapter, master } = workQueue[index];

      if (supabase && !force && !requestedMaster) {
        const { data: latestDaily } = await supabase
          .from("daily_packages")
          .select("updated_at")
          .eq("master_code", master.master_code)
          .gte("departure_date", monthMeta.startDate)
          .lte("departure_date", monthMeta.endDate)
          .order("updated_at", { ascending: false })
          .limit(1);

        const itemTtl = isWithinTtl(
          latestDaily?.[0]?.updated_at ?? null,
          ttlMinutes,
        );
        if (itemTtl.withinTtl) {
          skippedMasters.push(master.master_code);
          logProgress(
            `   [${index + 1}/${workQueue.length}] ${master.master_code}: TTL(${ttlMinutes}분) 이내로 스킵`,
          );
          continue;
        }
      }

      if (!dryRun) {
        const waitedMs = await waitJitterDelay();
        totalDelayMs += waitedMs;
        logProgress(
          `   [${index + 1}/${workQueue.length}] [${itemProvider}] ${master.master_code}: 안전 대기 ${waitedMs}ms 후 수집 요청...`,
        );
      } else {
        logProgress(
          `   [${index + 1}/${workQueue.length}] [${itemProvider}] ${master.master_code}: [DRY-RUN] 수집 시뮬레이션...`,
        );
      }

      const dailyItems = await adapter.fetchDailyPackages({
        targetMonth: options.targetMonth,
        startDate: monthMeta.startDate,
        endDate: monthMeta.endDate,
        masterCode: master.master_code,
      });

      if (supabase && dailyItems.length > 0) {
        const CHUNK_SIZE = 200;
        for (let offset = 0; offset < dailyItems.length; offset += CHUNK_SIZE) {
          const chunk = dailyItems.slice(offset, offset + CHUNK_SIZE);
          const { error: dailyError } = await supabase
            .from("daily_packages")
            .upsert(chunk, {
              onConflict: "master_code,detail_code,departure_date",
            });

          if (dailyError) {
            throw new Error(
              `daily_packages Upsert 실패 (${master.master_code}): ${dailyError.message}`,
            );
          }
        }

        await refreshMasterMinPrice(supabase, master.master_code);
      }

      fetchedPackagesCount += dailyItems.length;
      logProgress(
        `   -> ${master.master_code}: ${dailyItems.length}건 ${dryRun ? "시뮬레이션" : "Upsert"} 완료`,
      );
    }

    const durationMs = Date.now() - startedAt;
    const summaryMsg = `${monthMeta.label}${requestedMaster ? ` (${requestedMaster})` : ""} 수집 완료: 대표 ${fetchedMastersCount}건, 세부 ${fetchedPackagesCount}건${skippedMasters.length > 0 ? `, TTL 스킵 ${skippedMasters.length}개` : ""} (${mode.toUpperCase()}/${provider}, 대기 ${(totalDelayMs / 1000).toFixed(1)}초)`;

    if (supabase) {
      await writeCollectLog({
        supabase,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        status: "success",
        fetchedCount: fetchedPackagesCount,
        message: `[${trigger.toUpperCase()}][${mode}][${provider}] ${summaryMsg}`,
      });
    }

    logProgress(`[완료] ${summaryMsg}`);

    return {
      ok: true,
      status: "success",
      mode,
      provider,
      targetMonth: options.targetMonth,
      masterCode: requestedMaster,
      fetchedMasters: fetchedMastersCount,
      fetchedPackages: fetchedPackagesCount,
      skippedMasters,
      totalDelayMs,
      durationMs,
      ttlMinutes,
      message: summaryMsg,
    };
  } catch (error: unknown) {
    const durationMs = Date.now() - startedAt;

    if (isCircuitBreakerError(error)) {
      const resultStatus: "blocked" | "error" =
        error.reason === "NOT_CONFIGURED" ? "error" : "blocked";
      const logStatus: CollectLogStatus =
        resultStatus === "blocked" ? "blocked" : "error";

      if (supabase) {
        await writeCollectLog({
          supabase,
          targetMonth: options.targetMonth,
          masterCode: requestedMaster,
          status: logStatus,
          fetchedCount: fetchedPackagesCount,
          message: `[${trigger.toUpperCase()}][${mode}][${error.reason}] ${error.message}`,
        });
      }

      logProgress(`[Circuit Breaker 중단: ${error.reason}] ${error.message}`);

      return {
        ok: false,
        status: resultStatus,
        mode,
        provider,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        fetchedMasters: fetchedMastersCount,
        fetchedPackages: fetchedPackagesCount,
        skippedMasters,
        totalDelayMs,
        durationMs,
        ttlMinutes,
        message: error.message,
        errorCode: error.reason,
      };
    }

    const detail = error instanceof Error ? error.message : String(error);
    if (supabase) {
      await writeCollectLog({
        supabase,
        targetMonth: options.targetMonth,
        masterCode: requestedMaster,
        status: "error",
        fetchedCount: fetchedPackagesCount,
        message: `[${trigger.toUpperCase()}][${mode}] ${detail}`,
      });
    }

    logProgress(`[오류] ${detail}`);

    return {
      ok: false,
      status: "error",
      mode,
      provider,
      targetMonth: options.targetMonth,
      masterCode: requestedMaster,
      fetchedMasters: fetchedMastersCount,
      fetchedPackages: fetchedPackagesCount,
      skippedMasters,
      totalDelayMs,
      durationMs,
      ttlMinutes,
      message: detail,
      errorCode: "COLLECT_ERROR",
    };
  }
}
