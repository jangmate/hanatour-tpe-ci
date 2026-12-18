"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PackagesApiResponse } from "@/app/api/packages/route";
import { SetupStatusCard } from "@/components/SetupStatusCard";
import type { SafeCollectResult } from "@/lib/collector/service";
import {
  DEFAULT_SEARCH_CONDITIONS,
  TARGET_MONTHS,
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
import { formatPrice, formatPriceDiffCompact } from "@/lib/utils/format";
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

  const [viewMode, setViewMode] = useState<DashboardViewMode>("calendar");
  const [activeMonth, setActiveMonth] = useState<TargetMonth>("202701");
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

  const reloadPackages = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const json = await fetchPackages();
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
  }, [fetchPackages]);

  useEffect(() => {
    let active = true;
    fetchPackages()
      .then((json) => {
        if (active) {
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
  }, [fetchPackages]);

  const collectLogs = useMemo(() => payload?.collectLogs ?? [], [payload]);

  const enrichedPackages = useMemo(() => {
    if (!payload) return [];
    return enrichPackages(payload.dailyPackages, payload.masterProducts);
  }, [payload]);

  const filteredPackages = useMemo(
    () => filterPackages(enrichedPackages, filters),
    [enrichedPackages, filters],
  );

  const overallStats = useMemo(() => {
    const compMap = buildComparisonIndex(filteredPackages);
    return summarizeComparisons(compMap.values());
  }, [filteredPackages]);

  const monthProviderCounts = useMemo(() => {
    const map = {} as Record<
      TargetMonth,
      { hanatour: number; modetour: number; filtered: number; total: number }
    >;

    for (const m of TARGET_MONTHS) {
      const prefix = `${m.year}-${String(m.month).padStart(2, "0")}`;
      const monthAll = enrichedPackages.filter((p) =>
        p.departure_date.startsWith(prefix),
      );
      const monthFiltered = filteredPackages.filter((p) =>
        p.departure_date.startsWith(prefix),
      );
      map[m.code] = {
        hanatour: monthAll.filter((p) => p.provider === "hanatour").length,
        modetour: monthAll.filter((p) => p.provider === "modetour").length,
        filtered: monthFiltered.length,
        total: monthAll.length,
      };
    }

    return map;
  }, [enrichedPackages, filteredPackages]);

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

      const storedPasscode = readStoredPasscode();
      if (!storedPasscode) {
        setPendingCollect({ month, force });
        setPasscodeError(null);
        setPasscodeModalOpen(true);
        return;
      }

      void executeCollect(month, force, storedPasscode);
    },
    [collectingMonth, executeCollect],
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
    downloadPackagesCsv(filteredPackages);
  }, [filteredPackages]);

  const pendingLabel = pendingCollect
    ? TARGET_MONTHS.find((m) => m.code === pendingCollect.month)?.label ??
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
                중화항공 ({DEFAULT_SEARCH_CONDITIONS.depAirCds})
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                S · M · CA 1:1 비교
              </span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              하나투어 vs 모두투어 패키지 일자별 가격 비교
            </h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              S · M · CA 3개 등급에 대해 하나투어와 모두투어(우리 상품)의 일자별
              상품가와 차액을 한눈에 비교합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHealthCard((prev) => !prev)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {showHealthCard ? "DB 상태 진단 닫기" : "DB 상태 진단"}
            </button>
          </div>
        </div>

        {/* 비교 요약 KPI */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-xl bg-emerald-50/70 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-emerald-700">
              모두(우리) 저렴 (전체 비교)
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-emerald-700 sm:text-lg">
              {overallStats.modeCheaperCount}건
              {overallStats.avgModeSave !== null && (
                <span className="ml-1 text-xs font-medium">
                  (평균 -{formatPriceDiffCompact(overallStats.avgModeSave)})
                </span>
              )}
            </p>
          </div>
          <div className="rounded-xl bg-rose-50/70 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-rose-700">
              하나투어 저렴 (전체 비교)
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-rose-700 sm:text-lg">
              {overallStats.hanaCheaperCount}건
              {overallStats.avgHanaSave !== null && (
                <span className="ml-1 text-xs font-medium">
                  (평균 -{formatPriceDiffCompact(overallStats.avgHanaSave)})
                </span>
              )}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-violet-700">
              하나투어 최저가
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-slate-900 sm:text-lg">
              {formatPrice(overallStats.hanaMinPrice)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-teal-700">
              모두투어(우리) 최저가
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-slate-900 sm:text-lg">
              {formatPrice(overallStats.modeMinPrice)}
            </p>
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

      {loading && !payload ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : (
        <>
          <CollectControlPanel
            source={payload?.source ?? "mock-fallback"}
            warning={payload?.warning ?? null}
            collectLogs={collectLogs}
            activeMonth={activeMonth}
            monthProviderCounts={monthProviderCounts}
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

          <FilterBar
            viewMode={viewMode}
            filters={filters}
            onChangeViewMode={setViewMode}
            onChangeFilters={setFilters}
            onResetFilters={() => setFilters(DEFAULT_DASHBOARD_FILTERS)}
          />

          {viewMode === "calendar" ? (
            <CalendarView
              activeMonth={activeMonth}
              activeTier={activeTier}
              selectedTiersFilter={filters.selectedTiers}
              packages={filteredPackages}
              selectedDate={drawerState?.dateStr ?? null}
              hasActiveFilters={hasActiveFilters}
              onSelectMonth={setActiveMonth}
              onSelectTier={setActiveTier}
              onSelectDate={(dateStr, tier) =>
                setDrawerState({ dateStr, tier })
              }
              onResetFilters={() => setFilters(DEFAULT_DASHBOARD_FILTERS)}
            />
          ) : (
            <MatrixTableView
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
        </>
      )}

      <DayDetailDrawer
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
