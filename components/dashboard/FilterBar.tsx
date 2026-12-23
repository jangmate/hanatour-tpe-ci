"use client";

import {
  type CompetitorCode,
  PRODUCT_PAIRS,
  type TierCode,
} from "@/lib/constants";
import {
  type CheaperSideFilter,
  countActiveFilters,
  type DashboardFilters,
  type DashboardViewMode,
} from "@/lib/utils/filters";
import { getCompetitorMeta } from "@/lib/utils/format";

interface FilterBarProps {
  activeCompetitor: CompetitorCode;
  viewMode: DashboardViewMode;
  activeTier: TierCode;
  filters: DashboardFilters;
  onChangeViewMode: (mode: DashboardViewMode) => void;
  onSelectTier: (tier: TierCode) => void;
  onChangeFilters: (next: DashboardFilters) => void;
  onResetFilters: () => void;
}

export function FilterBar({
  activeCompetitor,
  viewMode,
  activeTier,
  filters,
  onChangeViewMode,
  onSelectTier,
  onChangeFilters,
  onResetFilters,
}: FilterBarProps) {
  const competitorMeta = getCompetitorMeta(activeCompetitor);
  const cheaperSideOptions: ReadonlyArray<{
    value: CheaperSideFilter;
    label: string;
  }> = [
    { value: "all", label: "전체" },
    { value: "modetour", label: "모두" },
    { value: "competitor", label: competitorMeta.shortName },
  ];
  const activeCount = countActiveFilters(filters);
  const activePair = PRODUCT_PAIRS.find((p) => p.tier === activeTier);

  const toggleTier = (tier: TierCode) => {
    const exists = filters.selectedTiers.includes(tier);
    const nextTiers = exists
      ? filters.selectedTiers.filter((t) => t !== tier)
      : [...filters.selectedTiers, tier];
    onChangeFilters({ ...filters, selectedTiers: nextTiers });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div
          className="inline-flex rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="대시보드 뷰 전환"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "calendar"}
            onClick={() => onChangeViewMode("calendar")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              viewMode === "calendar"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            상품별
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "matrix"}
            onClick={() => onChangeViewMode("matrix")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              viewMode === "matrix"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            전체
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                bookableOnly: !filters.bookableOnly,
              })
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filters.bookableOnly
                ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            예약가능 · 출발확정만 보기
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                excludeClosed: !filters.excludeClosed,
              })
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filters.excludeClosed
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            마감 제외
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              필터 초기화 ({activeCount})
            </button>
          )}
        </div>
      </div>

      {/* 등급 선택 & 가격 우위 필터 */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        {viewMode === "calendar" ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRODUCT_PAIRS.map((pair) => {
                const active = pair.tier === activeTier;
                return (
                  <button
                    key={pair.tier}
                    type="button"
                    onClick={() => onSelectTier(pair.tier)}
                    title={`${competitorMeta.shortName} ${competitorMeta.getDisplayCode(pair)} ↔ 모두 ${pair.modetourProductCode2}`}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {pair.tier}
                  </button>
                );
              })}
            </div>

            {activePair && (
              <p className="text-[11px] font-medium text-slate-500">
                {competitorMeta.name}{" "}
                <code className={`font-mono ${competitorMeta.textClass}`}>
                  {competitorMeta.getDisplayCode(activePair)}
                </code>{" "}
                ↔ 모두투어{" "}
                <code className="font-mono text-emerald-700">
                  {activePair.modetourProductCode2}
                </code>
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              비교 등급
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({ ...filters, selectedTiers: [] })
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  filters.selectedTiers.length === 0
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                전체
              </button>
              {PRODUCT_PAIRS.map((pair) => {
                const selected = filters.selectedTiers.includes(pair.tier);
                return (
                  <button
                    key={pair.tier}
                    type="button"
                    onClick={() => toggleTier(pair.tier)}
                    title={`${competitorMeta.shortName} ${competitorMeta.getDisplayCode(pair)} ↔ 모두 ${pair.modetourProductCode2}`}
                    className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold transition ${
                      selected
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {pair.tier}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">
            가격 우위
          </span>
          <div className="flex flex-wrap gap-1.5">
            {cheaperSideOptions.map((opt) => {
              const active = filters.cheaperSide === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onChangeFilters({ ...filters, cheaperSide: opt.value })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? opt.value === "modetour"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : opt.value === "competitor"
                          ? competitorMeta.filterActiveClass
                          : "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
