"use client";

import { useCallback, useEffect, useState } from "react";

interface HealthPayload {
  ok: boolean;
  checkedAt: string;
  env: {
    hasUrl: boolean;
    hasAnonKey: boolean;
    hasServiceRoleKey: boolean;
    isReadyForRead: boolean;
    isReadyForWrite: boolean;
  };
  database: {
    connected: boolean;
    counts: {
      master_products: number | null;
      daily_packages: number | null;
      collect_logs: number | null;
    };
    error: string | null;
  };
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        ok
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20"
          : "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {label}
    </span>
  );
}

export function SetupStatusCard() {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchHealthPayload = useCallback(async (): Promise<HealthPayload> => {
    const response = await fetch("/api/health", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as HealthPayload;
  }, []);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const json = await fetchHealthPayload();
      setData(json);
    } catch (error: unknown) {
      setFetchError(
        error instanceof Error ? error.message : "상태 확인 요청에 실패했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchHealthPayload]);

  useEffect(() => {
    let active = true;
    fetchHealthPayload()
      .then((json) => {
        if (active) {
          setData(json);
          setFetchError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFetchError(
            error instanceof Error
              ? error.message
              : "상태 확인 요청에 실패했습니다.",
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
  }, [fetchHealthPayload]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Supabase 연결 및 테이블 상태
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              GET /api/health
            </code>{" "}
            진단 결과
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkHealth()}
          disabled={loading}
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "확인 중..." : "다시 확인"}
        </button>
      </div>

      {fetchError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          헬스체크 호출 실패: {fetchError}
        </div>
      )}

      {data && (
        <div className="mt-5 space-y-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              환경변수 설정 (.env.local)
            </h3>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="font-mono text-xs text-slate-700">
                  SUPABASE_URL
                </span>
                <StatusBadge
                  ok={data.env.hasUrl}
                  label={data.env.hasUrl ? "설정됨" : "미설정"}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="font-mono text-xs text-slate-700">
                  ANON_KEY
                </span>
                <StatusBadge
                  ok={data.env.hasAnonKey}
                  label={data.env.hasAnonKey ? "설정됨" : "미설정"}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="font-mono text-xs text-slate-700">
                  SERVICE_ROLE_KEY
                </span>
                <StatusBadge
                  ok={data.env.hasServiceRoleKey}
                  label={data.env.hasServiceRoleKey ? "설정됨" : "미설정"}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                데이터베이스 테이블 행 수
              </h3>
              <StatusBadge
                ok={data.database.connected}
                label={data.database.connected ? "DB 연결 정상" : "연결 대기"}
              />
            </div>

            {data.database.error && (
              <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                {data.database.error}
              </p>
            )}

            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-mono text-xs text-slate-500">
                  master_products
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {data.database.counts.master_products ?? "-"}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    건
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-mono text-xs text-slate-500">
                  daily_packages
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {data.database.counts.daily_packages ?? "-"}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    건
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-mono text-xs text-slate-500">
                  collect_logs
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {data.database.counts.collect_logs ?? "-"}
                  <span className="ml-1 text-sm font-normal text-slate-500">
                    건
                  </span>
                </p>
              </div>
            </div>
          </div>

          <p className="text-right text-xs text-slate-400">
            마지막 확인: {new Date(data.checkedAt).toLocaleString("ko-KR")}
          </p>
        </div>
      )}
    </section>
  );
}
