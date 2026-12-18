import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  getSupabaseEnvStatus,
} from "@/lib/supabase/server";

interface HealthResponseBody {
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

export async function GET(): Promise<NextResponse<HealthResponseBody>> {
  const env = getSupabaseEnvStatus();
  const checkedAt = new Date().toISOString();

  if (!env.isReadyForRead) {
    return NextResponse.json(
      {
        ok: false,
        checkedAt,
        env,
        database: {
          connected: false,
          counts: {
            master_products: null,
            daily_packages: null,
            collect_logs: null,
          },
          error:
            "Supabase 환경변수(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)가 설정되지 않았습니다.",
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  try {
    const supabase = createSupabaseServerClient();

    const [masterRes, dailyRes, logsRes] = await Promise.all([
      supabase
        .from("master_products")
        .select("master_code", { count: "exact", head: true }),
      supabase
        .from("daily_packages")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("collect_logs")
        .select("id", { count: "exact", head: true }),
    ]);

    const firstError =
      masterRes.error ?? dailyRes.error ?? logsRes.error ?? null;

    if (firstError) {
      return NextResponse.json(
        {
          ok: false,
          checkedAt,
          env,
          database: {
            connected: false,
            counts: {
              master_products: masterRes.count ?? null,
              daily_packages: dailyRes.count ?? null,
              collect_logs: logsRes.count ?? null,
            },
            error: `DB 조회 오류 (${firstError.message}). supabase/schema.sql 실행 여부를 확인해 주세요.`,
          },
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        checkedAt,
        env,
        database: {
          connected: true,
          counts: {
            master_products: masterRes.count ?? 0,
            daily_packages: dailyRes.count ?? 0,
            collect_logs: logsRes.count ?? 0,
          },
          error: null,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        checkedAt,
        env,
        database: {
          connected: false,
          counts: {
            master_products: null,
            daily_packages: null,
            collect_logs: null,
          },
          error: message,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
