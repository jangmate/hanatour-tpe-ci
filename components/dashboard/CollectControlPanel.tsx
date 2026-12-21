"use client";

import type { TargetMonthMeta } from "@/lib/constants";
import type { CollectLog, TargetMonth } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils/format";

export interface CollectFeedback {
  type: "success" | "skipped" | "blocked" | "error";
  month: TargetMonth;
  message: string;
  errorCode?: string;
}

interface CollectControlPanelProps {
  targetMonths: readonly TargetMonthMeta[];
  source: "supabase" | "mock-fallback";
  warning: string | null;
  collectLogs: CollectLog[];
  activeMonth: TargetMonth;
  monthProviderCounts: Record<
    TargetMonth,
    { hanatour: number; modetour: number; filtered: number; total: number }
  >;
  totalFilteredCount: number;
  isReloading: boolean;
  collectingMonth: TargetMonth | null;
  collectFeedback: CollectFeedback | null;
  onSelectMonth: (month: TargetMonth) => void;
  onRefreshMonth: (month: TargetMonth) => void;
  onForceRefreshMonth: (month: TargetMonth) => void;
  onOpenPasscodeModal: () => void;
  onReloadData: () => void;
  onDownloadCsv: () => void;
  onDismissFeedback: () => void;
}

function getLatestLogForMonth(
  logs: CollectLog[],
  monthCode: TargetMonth,
): CollectLog | null {
  let latest: CollectLog | null = null;
  for (const log of logs) {
    if (log.target_month !== monthCode) {
      continue;
    }
    if (
      !latest ||
      new Date(log.created_at).getTime() > new Date(latest.created_at).getTime()
    ) {
      latest = log;
    }
  }
  return latest;
}

function getLogDotClass(log: CollectLog | null): string {
  if (!log) return "bg-slate-300";
  if (log.status === "success") return "bg-emerald-500";
  if (log.status === "blocked") return "bg-rose-500";
  return "bg-amber-500";
}

function getFeedbackBoxClass(type: CollectFeedback["type"]): string {
  switch (type) {
    case "success":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "skipped":
      return "border-blue-200 bg-blue-50 text-blue-900";
    case "blocked":
      return "border-rose-300 bg-rose-50 text-rose-900";
    case "error":
      return "border-amber-200 bg-amber-50 text-amber-900";
  }
}

export function CollectControlPanel({
  targetMonths,
  source,
  warning,
  collectLogs,
  activeMonth,
  monthProviderCounts,
  totalFilteredCount,
  isReloading,
  collectingMonth,
  collectFeedback,
  onSelectMonth,
  onRefreshMonth,
  onForceRefreshMonth,
  onOpenPasscodeModal,
  onReloadData,
  onDownloadCsv,
  onDismissFeedback,
}: CollectControlPanelProps) {
  const isCollectingAny = collectingMonth !== null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base font-semibold text-slate-900">
            월별 수집 현황 및 제어
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              source === "supabase"
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20"
                : "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                source === "supabase" ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            {source === "supabase" ? "Supabase DB" : "Mock 폴백"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPasscodeModal}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
          >
            수집 비밀번호
          </button>
          <button
            type="button"
            onClick={onReloadData}
            disabled={isReloading || isCollectingAny}
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {isReloading ? "불러오는 중..." : "DB 새로고침"}
          </button>
          <button
            type="button"
            onClick={onDownloadCsv}
            disabled={totalFilteredCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
          >
            <span>CSV 다운로드</span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">
              {totalFilteredCount}건
            </span>
          </button>
        </div>
      </div>

      {warning && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900">
          {warning}
        </div>
      )}

      {collectingMonth && (
        <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-900">
          <span className="inline-block h-2.5 w-2.5 animate-ping rounded-full bg-blue-600" />
          <span>
            {targetMonths.find((m) => m.code === collectingMonth)?.label ??
              collectingMonth}{" "}
            안전 분할 수집 실행 중... (요청 간 1.5~3초 랜덤 대기, 동시성 1)
          </span>
        </div>
      )}

      {collectFeedback && (
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs leading-5 ${getFeedbackBoxClass(collectFeedback.type)}`}
        >
          <div className="space-y-1">
            <p className="font-medium">{collectFeedback.message}</p>
            {collectFeedback.type === "blocked" && (
              <p className="text-[11px] opacity-90">
                클라우드 IP 차단 또는 응답 이상이 의심되면 내 PC에서 백업 CLI를
                실행할 수 있습니다:{" "}
                <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px] text-rose-950">
                  npx tsx scripts/collect.ts --month={collectFeedback.month}
                </code>
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {collectFeedback.type === "skipped" && (
              <button
                type="button"
                disabled={isCollectingAny}
                onClick={() => onForceRefreshMonth(collectFeedback.month)}
                className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                강제 갱신
              </button>
            )}
            <button
              type="button"
              onClick={onDismissFeedback}
              className="rounded px-2 py-0.5 font-medium hover:bg-black/5"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {targetMonths.map((month) => {
          const latestLog = getLatestLogForMonth(collectLogs, month.code);
          const relTime = formatRelativeTime(latestLog?.created_at);
          const isActive = activeMonth === month.code;
          const isThisCollecting = collectingMonth === month.code;
          const counts = monthProviderCounts[month.code] ?? {
            hanatour: 0,
            modetour: 0,
            filtered: 0,
            total: 0,
          };

          return (
            <div
              key={month.code}
              role="button"
              tabIndex={0}
              onClick={() => onSelectMonth(month.code)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectMonth(month.code);
                }
              }}
              className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition ${
                isActive
                  ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30"
                  : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${getLogDotClass(latestLog)}`}
                      title={
                        latestLog
                          ? `상태: ${latestLog.status}`
                          : "수집 이력 없음"
                      }
                    />
                    <span className="text-sm font-bold text-slate-900">
                      {month.shortLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">
                    {month.shortLabel} · {relTime}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCollectingAny}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRefreshMonth(month.code);
                  }}
                  className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                    isThisCollecting
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  }`}
                >
                  {isThisCollecting ? "수집 중..." : "갱신"}
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px]">
                <span className="font-mono font-semibold text-violet-700">
                  하나 {counts.hanatour}
                </span>
                <span className="font-mono font-semibold text-emerald-700">
                  모두 {counts.modetour}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
