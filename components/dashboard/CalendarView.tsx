"use client";

import { useMemo } from "react";
import type {
  CompetitorCode,
  TargetMonthMeta,
  TierCode,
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
import { formatPrice, getCompetitorMeta } from "@/lib/utils/format";

interface CalendarViewProps {
  activeCompetitor: CompetitorCode;
  targetMonths: readonly TargetMonthMeta[];
  activeMonth: TargetMonth;
  activeTier: TierCode;
  packages: EnrichedDailyPackage[];
  selectedDate: string | null;
  hasActiveFilters: boolean;
  onSelectMonth: (month: TargetMonth) => void;
  onSelectDate: (dateStr: string, tier: TierCode) => void;
  onResetFilters: () => void;
}

const WEEKDAY_HEADERS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function CalendarView({
  activeCompetitor,
  targetMonths,
  activeMonth,
  activeTier,
  packages,
  selectedDate,
  hasActiveFilters,
  onSelectMonth,
  onSelectDate,
  onResetFilters,
}: CalendarViewProps) {
  const competitorMeta = getCompetitorMeta(activeCompetitor);
  const monthMeta =
    targetMonths.find((m) => m.code === activeMonth) ?? targetMonths[0];

  const comparisonMap = useMemo(
    () => buildComparisonIndex(packages, activeCompetitor),
    [packages, activeCompetitor],
  );

  const { dayComparisons, summaryStats } = useMemo(() => {
    const prefix = `${monthMeta.year}-${String(monthMeta.month).padStart(2, "0")}`;
    const map = new Map<string, DateTierComparison>();

    for (const comp of comparisonMap.values()) {
      if (comp.tier === activeTier && comp.dateStr.startsWith(prefix)) {
        map.set(comp.dateStr, comp);
      }
    }

    return {
      dayComparisons: map,
      summaryStats: summarizeComparisons(map.values()),
    };
  }, [comparisonMap, activeTier, monthMeta]);

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(
      Date.UTC(monthMeta.year, monthMeta.month, 0),
    ).getUTCDate();
    const firstWeekday = new Date(
      Date.UTC(monthMeta.year, monthMeta.month - 1, 1),
    ).getUTCDay();

    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, dateStr: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const mm = String(monthMeta.month).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      cells.push({
        day,
        dateStr: `${monthMeta.year}-${mm}-${dd}`,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [monthMeta]);

  return (
    <div>
      {/* 월 탭 */}
      <div className="mt-3.5 flex gap-2 overflow-x-auto pb-2">
        {targetMonths.map((tab) => {
          const active = tab.code === activeMonth;
          return (
            <button
              key={tab.code}
              type="button"
              onClick={() => onSelectMonth(tab.code)}
              className={`flex shrink-0 items-center rounded-xl border px-3.5 py-2 text-left transition ${
                active
                  ? "border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600/20"
                  : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white"
              }`}
            >
              <span className="text-xs font-bold">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 월간 비교 요약 스트립 */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-5">
        <div>
          <p className="text-[11px] font-medium text-emerald-700">
            모두투어
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 sm:text-base">
            {summaryStats.modeCheaperCount}일
          </p>
        </div>
        <div>
          <p className={`text-[11px] font-medium ${competitorMeta.textClass}`}>
            {competitorMeta.name}
          </p>
          <p
            className={`mt-0.5 font-mono text-sm font-bold sm:text-base ${competitorMeta.textClass}`}
          >
            {summaryStats.competitorCheaperCount}일
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-600">동일가</p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-700 sm:text-base">
            {summaryStats.equalCount}일
          </p>
        </div>
        <div>
          <p className={`text-[11px] font-medium ${competitorMeta.textClass}`}>
            {monthMeta.shortLabel} {competitorMeta.name} 최저가
          </p>
          <p
            className={`mt-0.5 font-mono text-sm font-bold sm:text-base ${competitorMeta.textClass}`}
          >
            {formatPrice(summaryStats.competitorMinPrice)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-emerald-700">
            {monthMeta.shortLabel} 모두투어 최저가
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 sm:text-base">
            {formatPrice(summaryStats.modeMinPrice)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex justify-end text-[11px] text-slate-500">
        <span>날짜 칸 클릭 시 S·M·CA 전체 비교 및 상세 열림</span>
      </div>

      {dayComparisons.size === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 py-14 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {monthMeta.label} ({activeTier})에 표시할 비교 데이터가 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            상단 월 카드의 [갱신] 버튼으로 해당 월을 수집하거나 필터를 완화해
            보세요.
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
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[680px]">
            {/* 요일 헤더 */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold">
              {WEEKDAY_HEADERS.map((label, idx) => (
                <div
                  key={label}
                  className={`py-1.5 ${
                    idx === 0
                      ? "text-rose-600"
                      : idx === 6
                        ? "text-blue-600"
                        : "text-slate-600"
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            {/* 7열 날짜 셀 */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, index) => {
                if (!cell.day || !cell.dateStr) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="min-h-[106px] rounded-xl bg-slate-50/50 sm:min-h-[118px]"
                    />
                  );
                }

                const comp = dayComparisons.get(cell.dateStr);
                const weekdayIdx = index % 7;
                const isSelected = selectedDate === cell.dateStr;
                const badge = comp ? getDiffBadgeInfo(comp) : null;

                const cellBg = !comp
                  ? "cursor-default border-slate-100 bg-slate-50/40 text-slate-300"
                  : isSelected
                    ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/30"
                    : comp.winner === "modetour"
                      ? "border-emerald-300 bg-emerald-50/35 hover:border-emerald-500"
                      : comp.winner === "competitor"
                        ? competitorMeta.cellClass
                        : comp.winner === "equal"
                          ? "border-slate-300 bg-slate-100/70 hover:border-slate-400"
                          : "border-slate-200 bg-white hover:border-blue-400";

                return (
                  <button
                    key={buildComparisonKey(cell.dateStr, activeTier)}
                    type="button"
                    disabled={!comp}
                    onClick={() =>
                      comp && onSelectDate(cell.dateStr!, activeTier)
                    }
                    className={`flex min-h-[106px] flex-col justify-between rounded-xl border p-2 text-left transition sm:min-h-[118px] sm:p-2.5 ${cellBg}`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`text-xs font-bold sm:text-sm ${
                          !comp
                            ? "text-slate-300"
                            : weekdayIdx === 0
                              ? "text-rose-600"
                              : weekdayIdx === 6
                                ? "text-blue-600"
                                : "text-slate-800"
                        }`}
                      >
                        {cell.day}
                      </span>
                    </div>

                    {comp ? (
                      <div className="mt-1 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-semibold ${competitorMeta.textClass}`}
                          >
                            {competitorMeta.shortName}
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              comp.winner === "competitor"
                                ? competitorMeta.textClass
                                : "text-slate-800"
                            }`}
                          >
                            {formatPrice(comp.competitorMinPrice)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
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
                          <div
                            className={`mt-1 w-full rounded px-1.5 py-0.5 text-center text-[10px] font-bold leading-tight ${badge.className}`}
                          >
                            {badge.label}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-300">-</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
