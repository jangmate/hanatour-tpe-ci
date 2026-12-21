"use client";

import { useMemo, useState } from "react";
import {
  PRODUCT_PAIRS,
  type TargetMonthMeta,
  TIER_ORDER,
  type TierCode,
} from "@/lib/constants";
import type { TargetMonth } from "@/lib/types";
import {
  buildComparisonIndex,
  buildComparisonKey,
  type DateTierComparison,
  getDiffBadgeInfo,
  summarizeComparisons,
} from "@/lib/utils/comparison";
import type { EnrichedDailyPackage } from "@/lib/utils/filters";
import {
  formatPrice,
  formatShortMonthDay,
  getWeekdayIndex,
  getWeekdayLabel,
} from "@/lib/utils/format";

interface MatrixTableViewProps {
  targetMonths: readonly TargetMonthMeta[];
  activeMonth: TargetMonth;
  selectedTiersFilter: TierCode[];
  packages: EnrichedDailyPackage[];
  hasActiveFilters: boolean;
  onSelectMonth: (month: TargetMonth) => void;
  onSelectCell: (dateStr: string, tier: TierCode) => void;
  onResetFilters: () => void;
}

export function MatrixTableView({
  targetMonths,
  activeMonth,
  selectedTiersFilter,
  packages,
  hasActiveFilters,
  onSelectMonth,
  onSelectCell,
  onResetFilters,
}: MatrixTableViewProps) {
  const [scope, setScope] = useState<"month" | "all">("month");

  const activeMonthMeta =
    targetMonths.find((m) => m.code === activeMonth) ?? targetMonths[0];
  const rangeLabel =
    targetMonths.length > 0
      ? `${targetMonths[0].shortLabel}~${targetMonths[targetMonths.length - 1].shortLabel}`
      : "전체";

  const scopedPackages = useMemo(() => {
    if (scope === "all") {
      return packages;
    }
    const prefix = `${activeMonthMeta.year}-${String(activeMonthMeta.month).padStart(2, "0")}`;
    return packages.filter((p) => p.departure_date.startsWith(prefix));
  }, [packages, scope, activeMonthMeta]);

  const { dateColumns, tierRows, comparisonMap } = useMemo(() => {
    const map = buildComparisonIndex(scopedPackages);
    const dateSet = new Set<string>();
    const activeTierSet =
      selectedTiersFilter.length > 0 ? new Set(selectedTiersFilter) : null;

    for (const comp of map.values()) {
      if (activeTierSet && !activeTierSet.has(comp.tier)) {
        continue;
      }
      dateSet.add(comp.dateStr);
    }

    const sortedDates = Array.from(dateSet).sort();

    const rows = TIER_ORDER.filter(
      (tier) => !activeTierSet || activeTierSet.has(tier),
    )
      .map((tier) => {
        const pair = PRODUCT_PAIRS.find((p) => p.tier === tier)!;
        const comps: DateTierComparison[] = [];
        for (const dateStr of sortedDates) {
          const comp = map.get(buildComparisonKey(dateStr, tier));
          if (comp) comps.push(comp);
        }
        return {
          tier,
          pair,
          stats: summarizeComparisons(comps),
          hasData: comps.length > 0,
        };
      })
      .filter((row) => row.hasData);

    return {
      dateColumns: sortedDates,
      tierRows: rows,
      comparisonMap: map,
    };
  }, [scopedPackages, selectedTiersFilter]);

  return (
    <div className="mt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setScope("month")}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                scope === "month"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              선택 월 ({activeMonthMeta.shortLabel})
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                scope === "all"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {rangeLabel} 전체
            </button>
          </div>

          {scope === "month" && (
            <div className="flex flex-wrap gap-1">
              {targetMonths.map((m) => (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => onSelectMonth(m.code)}
                  className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                    m.code === activeMonth
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="text-xs text-slate-500">
          등급 {tierRows.length}개 · 출발일 {dateColumns.length}일 · 셀 클릭 시
          상세 비교
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            모두투어 50,000원 저렴
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            하나투어 30,000원 저렴
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
            동일가
          </span>
        </span>
      </div>

      {tierRows.length === 0 || dateColumns.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 py-14 text-center">
          <p className="text-sm font-semibold text-slate-700">
            비교표에 표시할 데이터가 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            다른 월이나 {rangeLabel} 전체 보기를 선택하거나, 상단 [갱신]
            버튼으로 수집해 보세요.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              필터 초기화
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-20 min-w-[215px] border-r border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-700 sm:min-w-[245px]">
                  상품 등급 (하나 ↔ 모두 비교)
                </th>
                {dateColumns.map((dateStr) => {
                  const weekdayIdx = getWeekdayIndex(dateStr);
                  const weekdayLabel = getWeekdayLabel(dateStr);
                  return (
                    <th
                      key={dateStr}
                      className="min-w-[144px] border-r border-slate-100 px-2.5 py-2 text-center font-semibold last:border-r-0"
                    >
                      <div className="font-mono text-slate-800">
                        {formatShortMonthDay(dateStr)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          weekdayIdx === 0
                            ? "text-rose-600"
                            : weekdayIdx === 6
                              ? "text-blue-600"
                              : "text-slate-500"
                        }`}
                      >
                        ({weekdayLabel})
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tierRows.map(({ tier, pair, stats }) => (
                <tr key={tier} className="group hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3.5 py-3 align-top group-hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-extrabold text-white">
                        {tier}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                        모두 {stats.modeCheaperCount}승 · 하나{" "}
                        {stats.hanaCheaperCount}승
                      </span>
                    </div>

                    <div className="mt-2 space-y-0.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-violet-700">
                          하나 ({pair.hanatourMasterCode})
                        </span>
                        <span className="font-mono font-bold text-slate-800">
                          {formatPrice(stats.hanaMinPrice)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-emerald-700">
                          모두 ({pair.modetourProductCode2})
                        </span>
                        <span className="font-mono font-bold text-slate-800">
                          {formatPrice(stats.modeMinPrice)}
                        </span>
                      </div>
                    </div>
                  </td>

                  {dateColumns.map((dateStr) => {
                    const comp = comparisonMap.get(
                      buildComparisonKey(dateStr, tier),
                    );
                    if (!comp) {
                      return (
                        <td
                          key={`${tier}-${dateStr}`}
                          className="border-r border-slate-100 px-2 py-2 text-center text-slate-300 last:border-r-0"
                        >
                          -
                        </td>
                      );
                    }

                    const badge = getDiffBadgeInfo(comp);
                    const cellStyle =
                      comp.winner === "modetour"
                        ? "border-emerald-300 bg-emerald-50/45 hover:border-emerald-500"
                        : comp.winner === "hanatour"
                          ? "border-rose-400 bg-rose-50/85 ring-1 ring-rose-300/60 hover:border-rose-500 hover:bg-rose-100/70"
                          : "border-slate-200 bg-slate-50/60 hover:border-blue-400";

                    return (
                      <td
                        key={`${tier}-${dateStr}`}
                        className="border-r border-slate-100 p-1.5 align-middle last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectCell(dateStr, tier)}
                          className={`flex w-full flex-col gap-1 rounded-lg border px-2 py-1.5 text-left transition ${cellStyle}`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px]">
                            <span className="font-semibold text-violet-700">
                              하나
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                comp.winner === "hanatour"
                                  ? "text-violet-700"
                                  : "text-slate-800"
                              }`}
                            >
                              {formatPrice(comp.hanaMinPrice)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-1 text-[11px]">
                            <span className="font-semibold text-emerald-700">
                              모두
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                comp.winner === "modetour"
                                  ? "text-emerald-700"
                                  : "text-slate-800"
                              }`}
                            >
                              {formatPrice(comp.modeMinPrice)}
                            </span>
                          </div>

                          {badge && (
                            <div className="mt-0.5 flex justify-center">
                              <span
                                className={`w-full rounded px-1 py-0.5 text-center text-[10px] font-bold leading-tight ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
