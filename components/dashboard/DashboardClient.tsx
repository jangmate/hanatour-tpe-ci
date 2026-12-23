"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import type { PackagesApiResponse } from "@/app/api/packages/route";
import { SetupStatusCard } from "@/components/SetupStatusCard";
import type { SafeCollectResult } from "@/lib/collector/service";
import {
  COMPETITOR_ORDER,
  DEFAULT_SEARCH_CONDITIONS,
  type CompetitorCode,
  getTargetMonths,
  type TargetMonthMeta,
  type TierCode,
} from "@/lib/constants";
import type { TargetMonth } from "@/lib/types";
import {
  buildComparisonIndex,
  summarizeComparisons,
} from "@/lib/utils/comparison";
import { downloadPackagesCsv } from "@/lib/utils/csv";
import {
  countActiveFilters,
  DEFAULT_DASHBOARD_FILTERS,
  enrichPackages,
  filterPackages,
  type DashboardFilters,
  type DashboardViewMode,
} from "@/lib/utils/filters";
import { formatPrice, getCompetitorMeta } from "@/lib/utils/format";
import { CalendarView } from "./CalendarView";
import {
  type CollectFeedback,
  CollectControlPanel,
} from "./CollectControlPanel";
import { DayDetailDrawer } from "./DayDetailDrawer";
import { FilterBar } from "./FilterBar";
import { MatrixTableView } from "./MatrixTableView";
import { PasscodeModal } from "./PasscodeModal";

const PASSCODE_STORAGE_KEY = "hanatour_admin_passcode";
const PACKAGES_CACHE_KEY = "pkg_compare_packages_cache_v1";
const PACKAGES_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function readCachedPackages(): PackagesApiResponse | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(PACKAGES_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<PackagesApiResponse> | null;
    if (
      !parsed ||
      parsed.source !== "supabase" ||
      typeof parsed.fetchedAt !== "string" ||
      !Array.isArray(parsed.dailyPackages) ||
      !Array.isArray(parsed.masterProducts) ||
      !Array.isArray(parsed.collectLogs)
    ) {
      window.localStorage.removeItem(PACKAGES_CACHE_KEY);
      return null;
    }

    const fetchedAtMs = new Date(parsed.fetchedAt).getTime();
    if (
      Number.isNaN(fetchedAtMs) ||
      Date.now() - fetchedAtMs > PACKAGES_CACHE_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(PACKAGES_CACHE_KEY);
      return null;
    }

    return parsed as PackagesApiResponse;
  } catch {
    return null;
  }
}

function writeCachedPackages(data: PackagesApiResponse): void {
  if (typeof window === "undefined" || data.source !== "supabase") {
    return;
  }
  try {
    window.localStorage.setItem(PACKAGES_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function readStoredPasscode(): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.localStorage.getItem(PASSCODE_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function writeStoredPasscode(passcode: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(PASSCODE_STORAGE_KEY, passcode);
  } catch {
    // ignore storage quota errors
  }
}

function clearStoredPasscode(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(PASSCODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function DashboardClient() {
  const [payload, setPayload] = useState<PackagesApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showHealthCard, setShowHealthCard] = useState<boolean>(false);

  const [targetMonths, setTargetMonths] = useState<TargetMonthMeta[]>([]);
  const [activeCompetitor, setActiveCompetitor] =
    useState<CompetitorCode>("hanatour");
  const [viewMode, setViewMode] = useState<DashboardViewMode>("calendar");
  const [activeMonth, setActiveMonth] = useState<TargetMonth>("");
  const [activeTier, setActiveTier] = useState<TierCode>("S");
  const [filters, setFilters] = useState<DashboardFilters>(
    DEFAULT_DASHBOARD_FILTERS,
  );
  const [drawerState, setDrawerState] = useState<{
    dateStr: string;
    tier: TierCode | null;
  } | null>(null);

  const [collectingMonth, setCollectingMonth] = useState<TargetMonth | null>(
    null,
  );
  const [collectFeedback, setCollectFeedback] =
    useState<CollectFeedback | null>(null);

  const [passcodeModalOpen, setPasscodeModalOpen] = useState<boolean>(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [pendingCollect, setPendingCollect] = useState<{
    month: TargetMonth;
    force: boolean;
  } | null>(null);

  const fetchPackages = useCallback(async (): Promise<PackagesApiResponse> => {
    const response = await fetch("/api/packages", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as PackagesApiResponse;
  }, []);

  const syncTargetMonths = useCallback(() => {
    const latest = getTargetMonths(new Date());
    setTargetMonths((prev) => {
      const same =
        prev.length === latest.length &&
        prev.every((m, idx) => m.code === latest[idx]?.code);
      return same ? prev : latest;
    });
    setActiveMonth((prev) =>
      latest.some((m) => m.code === prev) ? prev : latest[0].code,
    );
  }, []);

  const reloadPackages = useCallback(async () => {
    syncTargetMonths();
    setLoading(true);
    setLoadError(null);
    try {
      const json = await fetchPackages();
      writeCachedPackages(json);
      setPayload(json);
    } catch (error: unknown) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "패키지 데이터를 불러오는 데 실패했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchPackages, syncTargetMonths]);

  useEffect(() => {
    let active = true;
    startTransition(() => {
      syncTargetMonths();
      const cached = readCachedPackages();
      if (cached) {
        setPayload(cached);
      }
    });
    fetchPackages()
      .then((json) => {
        if (active) {
          writeCachedPackages(json);
          setPayload(json);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "패키지 데이터를 불러오는 데 실패했습니다.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchPackages, syncTargetMonths]);

  const collectLogs = useMemo(() => payload?.collectLogs ?? [], [payload]);

  const competitorMeta = getCompetitorMeta(activeCompetitor);

  const enrichedPackages = useMemo(() => {
    if (!payload) return [];
    return enrichPackages(payload.dailyPackages, payload.masterProducts);
  }, [payload]);

  const filteredPackages = useMemo(
    () => filterPackages(enrichedPackages, filters, activeCompetitor),
    [enrichedPackages, filters, activeCompetitor],
  );

  const monthlyMinPrices = useMemo(() => {
    const compMap = buildComparisonIndex(filteredPackages, activeCompetitor);
    return targetMonths.slice(0, 4).map((m) => {
      const prefix = `${m.year}-${String(m.month).padStart(2, "0")}`;
      const monthComps = Array.from(compMap.values()).filter((comp) =>
        comp.dateStr.startsWith(prefix),
      );
      const stats = summarizeComparisons(monthComps);
      return {
        ...m,
        prefix,
        competitorMinPrice: stats.competitorMinPrice,
        modeMinPrice: stats.modeMinPrice,
      };
    });
  }, [filteredPackages, targetMonths, activeCompetitor]);

  const drawerItems = useMemo(() => {
    if (!drawerState) return [];
    return filteredPackages.filter(
      (p) => p.departure_date === drawerState.dateStr,
    );
  }, [drawerState, filteredPackages]);

  const hasActiveFilters = countActiveFilters(filters) > 0;

  const executeCollect = useCallback(
    async (month: TargetMonth, force: boolean, passcode: string) => {
      setActiveMonth(month);
      setCollectingMonth(month);
      setCollectFeedback(null);

      try {
        const response = await fetch("/api/collect", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-passcode": passcode,
          },
          body: JSON.stringify({
            targetMonth: month,
            provider: "all",
            force,
          }),
        });

        const data = (await response.json()) as Partial<SafeCollectResult> & {
          code?: string;
          message?: string;
        };

        if (response.status === 401) {
          clearStoredPasscode();
          setPendingCollect({ month, force });
          setPasscodeError(
            data.message ?? "수집 비밀번호가 올바르지 않습니다.",
          );
          setPasscodeModalOpen(true);
          return;
        }

        if (!response.ok) {
          setCollectFeedback({
            type: "error",
            month,
            message:
              data.message ?? `수집 API 오류 (HTTP ${response.status})`,
            errorCode: data.code,
          });
          return;
        }

        const status = data.status ?? (data.ok ? "success" : "error");
        setCollectFeedback({
          type: status,
          month,
          message: data.message ?? "수집 작업이 완료되었습니다.",
          errorCode: data.errorCode,
        });

        if (status === "success" || status === "blocked") {
          await reloadPackages();
        }
      } catch (error: unknown) {
        setCollectFeedback({
          type: "error",
          month,
          message:
            error instanceof Error
              ? `수집 요청 실패: ${error.message}`
              : "수집 요청 중 알 수 없는 오류가 발생했습니다.",
        });
      } finally {
        setCollectingMonth(null);
      }
    },
    [reloadPackages],
  );

  const triggerMonthCollect = useCallback(
    (month: TargetMonth, force: boolean) => {
      if (collectingMonth !== null) {
        return;
      }

      syncTargetMonths();

      const storedPasscode = readStoredPasscode();
      if (!storedPasscode) {
        setPendingCollect({ month, force });
        setPasscodeError(null);
        setPasscodeModalOpen(true);
        return;
      }

      void executeCollect(month, force, storedPasscode);
    },
    [collectingMonth, executeCollect, syncTargetMonths],
  );

  const handlePasscodeSubmit = useCallback(
    (passcode: string, remember: boolean) => {
      if (remember) {
        writeStoredPasscode(passcode);
      } else {
        clearStoredPasscode();
      }

      const nextTask = pendingCollect;
      setPendingCollect(null);
      setPasscodeError(null);
      setPasscodeModalOpen(false);

      if (nextTask) {
        void executeCollect(nextTask.month, nextTask.force, passcode);
      } else {
        setCollectFeedback({
          type: "success",
          month: activeMonth,
          message: remember
            ? "수집 비밀번호가 브라우저에 저장되었습니다. 이제 각 월 [갱신] 버튼을 바로 누르실 수 있습니다."
            : "수집 비밀번호가 확인되었습니다.",
        });
      }
    },
    [activeMonth, executeCollect, pendingCollect],
  );

  const handleDownloadCsv = useCallback(() => {
    if (filteredPackages.length === 0) return;
    downloadPackagesCsv(filteredPackages, activeCompetitor);
  }, [filteredPackages, activeCompetitor]);

  const handleChangeViewMode = useCallback(
    (mode: DashboardViewMode) => {
      setViewMode(mode);
      if (mode === "calendar" && filters.selectedTiers.length > 0) {
        setActiveTier(filters.selectedTiers[0]);
        setFilters((prev) => ({ ...prev, selectedTiers: [] }));
      }
    },
    [filters.selectedTiers],
  );

  const pendingLabel = pendingCollect
    ? targetMonths.find((m) => m.code === pendingCollect.month)?.label ??
      pendingCollect.month
    : null;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6 lg:py-8">
      {/* 상단 헤더 */}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                {DEFAULT_SEARCH_CONDITIONS.cityNm} ({DEFAULT_SEARCH_CONDITIONS.cityCd})
              </span>
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                중화항공 (CI161/CI162)
              </span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              패키지 가격 비교
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl bg-slate-100 p-1"
              role="tablist"
              aria-label="비교 경쟁사 선택"
            >
              {COMPETITOR_ORDER.map((code) => {
                const meta = getCompetitorMeta(code);
                const active = code === activeCompetitor;
                return (
                  <button
                    key={code}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCompetitor(code)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition sm:text-sm ${
                      active
                        ? meta.tabActiveClass
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                    />
                    vs {meta.name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowHealthCard((prev) => !prev)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {showHealthCard ? "DB 상태 진단 닫기" : "DB 상태 진단"}
            </button>
          </div>
        </div>

        {/* 월별 최저가 (조회 시점 기준 4개월) */}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold text-slate-600">월별 최저가</p>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {monthlyMinPrices.length === 0
              ? Array.from({ length: 4 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-[76px] animate-pulse rounded-xl border border-slate-100 bg-slate-50"
                  />
                ))
              : monthlyMinPrices.map((item) => (
                  <div
                    key={item.prefix}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                  >
                    <p className="text-xs font-bold text-slate-800">
                      {item.shortLabel}
                    </p>
                    <div className="mt-1.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-medium ${competitorMeta.textClass}`}
                        >
                          {competitorMeta.name}
                        </span>
                        <span
                          className={`font-mono font-bold ${competitorMeta.textClass}`}
                        >
                          {formatPrice(item.competitorMinPrice)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-emerald-700">
                          모두투어
                        </span>
                        <span className="font-mono font-bold text-emerald-700">
                          {formatPrice(item.modeMinPrice)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
          </div>
        </div>
      </header>

      {showHealthCard && <SetupStatusCard />}

      {loadError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          데이터 조회 실패: {loadError}{" "}
          <button
            type="button"
            onClick={() => void reloadPackages()}
            className="ml-2 font-semibold underline"
          >
            다시 시도
          </button>
        </div>
      )}

      {(loading && !payload) || targetMonths.length === 0 ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : (
        <>
          <CollectControlPanel
            targetMonths={targetMonths}
            source={payload?.source ?? "mock-fallback"}
            warning={payload?.warning ?? null}
            collectLogs={collectLogs}
            activeMonth={activeMonth}
            totalFilteredCount={filteredPackages.length}
            isReloading={loading}
            collectingMonth={collectingMonth}
            collectFeedback={collectFeedback}
            onSelectMonth={setActiveMonth}
            onRefreshMonth={(month) => triggerMonthCollect(month, false)}
            onForceRefreshMonth={(month) => triggerMonthCollect(month, true)}
            onOpenPasscodeModal={() => {
              setPendingCollect(null);
              setPasscodeError(null);
              setPasscodeModalOpen(true);
            }}
            onReloadData={() => void reloadPackages()}
            onDownloadCsv={handleDownloadCsv}
            onDismissFeedback={() => setCollectFeedback(null)}
          />

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <FilterBar
              activeCompetitor={activeCompetitor}
              viewMode={viewMode}
              activeTier={activeTier}
              filters={filters}
              onChangeViewMode={handleChangeViewMode}
              onSelectTier={setActiveTier}
              onChangeFilters={setFilters}
              onResetFilters={() => setFilters(DEFAULT_DASHBOARD_FILTERS)}
            />

            {viewMode === "calendar" ? (
              <CalendarView
                activeCompetitor={activeCompetitor}
                targetMonths={targetMonths}
                activeMonth={activeMonth}
                activeTier={activeTier}
                packages={filteredPackages}
                selectedDate={drawerState?.dateStr ?? null}
                hasActiveFilters={hasActiveFilters}
                onSelectMonth={setActiveMonth}
                onSelectDate={(dateStr, tier) =>
                  setDrawerState({ dateStr, tier })
                }
                onResetFilters={() => setFilters(DEFAULT_DASHBOARD_FILTERS)}
              />
            ) : (
              <MatrixTableView
                activeCompetitor={activeCompetitor}
                targetMonths={targetMonths}
                activeMonth={activeMonth}
                selectedTiersFilter={filters.selectedTiers}
                packages={filteredPackages}
                hasActiveFilters={hasActiveFilters}
                onSelectMonth={setActiveMonth}
                onSelectCell={(dateStr, tier) =>
                  setDrawerState({ dateStr, tier })
                }
                onResetFilters={() => setFilters(DEFAULT_DASHBOARD_FILTERS)}
              />
            )}
          </section>
        </>
      )}

      <DayDetailDrawer
        activeCompetitor={activeCompetitor}
        selectedDate={drawerState?.dateStr ?? null}
        highlightTier={drawerState?.tier ?? null}
        items={drawerItems}
        onClose={() => setDrawerState(null)}
      />

      <PasscodeModal
        open={passcodeModalOpen}
        errorMessage={passcodeError}
        pendingLabel={pendingLabel}
        hasStoredPasscode={passcodeModalOpen ? Boolean(readStoredPasscode()) : false}
        onSubmit={handlePasscodeSubmit}
        onClearStored={() => {
          clearStoredPasscode();
          setPasscodeModalOpen(false);
          setCollectFeedback({
            type: "skipped",
            month: activeMonth,
            message: "저장된 수집 비밀번호를 삭제했습니다.",
          });
        }}
        onClose={() => {
          setPendingCollect(null);
          setPasscodeError(null);
          setPasscodeModalOpen(false);
        }}
      />
    </main>
  );
}
