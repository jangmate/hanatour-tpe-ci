import { NextResponse } from "next/server";
import { getTargetMonths, TRACKED_MASTER_CODES } from "@/lib/constants";
import { generateMockDataset } from "@/lib/mockData";
import {
  createSupabaseServerClient,
  getSupabaseEnvStatus,
} from "@/lib/supabase/server";
import type { CollectLog, DailyPackage, MasterProduct } from "@/lib/types";

export interface PackagesApiResponse {
  source: "supabase" | "mock-fallback";
  warning: string | null;
  fetchedAt: string;
  masterProducts: MasterProduct[];
  dailyPackages: DailyPackage[];
  collectLogs: CollectLog[];
}

function buildMockFallbackPayload(warning: string): PackagesApiResponse {
  const now = new Date();
  const nowIso = now.toISOString();
  const mock = generateMockDataset(now);

  const masterProducts: MasterProduct[] = mock.masterProducts.map((item) => ({
    master_code: item.master_code,
    title: item.title,
    city_cd: item.city_cd ?? "TPE",
    airline_cd: item.airline_cd ?? "CI",
    min_price: item.min_price ?? null,
    rating: item.rating ?? null,
    tags: item.tags ?? [],
    updated_at: item.updated_at ?? nowIso,
  }));

  const dailyPackages: DailyPackage[] = mock.dailyPackages.map((item, idx) => ({
    id: idx + 1,
    master_code: item.master_code,
    detail_code: item.detail_code,
    departure_date: item.departure_date,
    duration: item.duration,
    price: item.price,
    booking_status: item.booking_status,
    flight_info: item.flight_info ?? null,
    product_url: item.product_url ?? null,
    updated_at: item.updated_at ?? nowIso,
  }));

  const collectLogs: CollectLog[] = mock.collectLogs.map((item, idx) => ({
    id: idx + 1,
    target_month: item.target_month,
    master_code: item.master_code ?? null,
    status: item.status,
    fetched_count: item.fetched_count ?? 0,
    message: item.message ?? null,
    created_at: item.created_at ?? nowIso,
  }));

  return {
    source: "mock-fallback",
    warning,
    fetchedAt: nowIso,
    masterProducts,
    dailyPackages,
    collectLogs,
  };
}

export async function GET(): Promise<NextResponse<PackagesApiResponse>> {
  const env = getSupabaseEnvStatus();
  const fetchedAt = new Date().toISOString();

  if (!env.isReadyForRead) {
    return NextResponse.json(
      buildMockFallbackPayload(
        "Supabase 환경변수 미설정으로 내장 Mock 데이터를 표시 중입니다.",
      ),
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  try {
    const supabase = createSupabaseServerClient();
    const targetMonths = getTargetMonths(new Date());
    const startDate = targetMonths[0].startDate;
    const endDate = targetMonths[targetMonths.length - 1].endDate;

    const trackedCodes = [...TRACKED_MASTER_CODES];
    const PAGE_SIZE = 1000;
    const MAX_PAGES = 10;

    const [masterRes, logsRes, firstDailyRes] = await Promise.all([
      supabase
        .from("master_products")
        .select("*")
        .in("master_code", trackedCodes)
        .order("min_price", { ascending: true, nullsFirst: false })
        .order("master_code", { ascending: true }),
      supabase
        .from("collect_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("daily_packages")
        .select("*")
        .in("master_code", trackedCodes)
        .gte("departure_date", startDate)
        .lte("departure_date", endDate)
        .order("departure_date", { ascending: true })
        .order("price", { ascending: true })
        .order("id", { ascending: true })
        .range(0, PAGE_SIZE - 1),
    ]);

    if (masterRes.error) {
      throw new Error(`master_products 조회 오류: ${masterRes.error.message}`);
    }
    if (logsRes.error) {
      throw new Error(`collect_logs 조회 오류: ${logsRes.error.message}`);
    }
    if (firstDailyRes.error) {
      throw new Error(
        `daily_packages 조회 오류: ${firstDailyRes.error.message}`,
      );
    }

    const dailyPackages: DailyPackage[] = [...(firstDailyRes.data ?? [])];

    if ((firstDailyRes.data?.length ?? 0) === PAGE_SIZE) {
      for (let page = 1; page < MAX_PAGES; page += 1) {
        const from = page * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, error } = await supabase
          .from("daily_packages")
          .select("*")
          .in("master_code", trackedCodes)
          .gte("departure_date", startDate)
          .lte("departure_date", endDate)
          .order("departure_date", { ascending: true })
          .order("price", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to);

        if (error) {
          throw new Error(`daily_packages 조회 오류: ${error.message}`);
        }

        if (!data || data.length === 0) {
          break;
        }

        dailyPackages.push(...data);

        if (data.length < PAGE_SIZE) {
          break;
        }
      }
    }

    const masterProducts: MasterProduct[] = (masterRes.data ?? [])
      .map((row) => ({
        ...row,
        tags: Array.isArray(row.tags) ? row.tags : [],
      }))
      .sort((a, b) => {
        const idxA = TRACKED_MASTER_CODES.indexOf(a.master_code);
        const idxB = TRACKED_MASTER_CODES.indexOf(b.master_code);
        return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
      });

    if (masterProducts.length === 0 && dailyPackages.length === 0) {
      return NextResponse.json(
        buildMockFallbackPayload(
          "Supabase 테이블이 비어 있어 내장 Mock 데이터를 표시 중입니다. (`npm run seed` 실행 시 DB 데이터로 전환됩니다.)",
        ),
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    return NextResponse.json(
      {
        source: "supabase",
        warning: null,
        fetchedAt,
        masterProducts,
        dailyPackages,
        collectLogs: logsRes.data ?? [],
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      buildMockFallbackPayload(
        `Supabase 조회 실패로 내장 Mock 데이터를 표시 중입니다. (${message})`,
      ),
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
