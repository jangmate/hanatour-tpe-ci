import path from "node:path";
import { config as loadEnv } from "dotenv";
import { getTargetMonths } from "../lib/constants";
import { generateMockDataset, INITIAL_SEED_LOG_MESSAGE } from "../lib/mockData";
import { createSupabaseAdminClient } from "../lib/supabase/server";

function loadEnvFiles(): void {
  const rootDir = process.cwd();
  loadEnv({ path: path.join(rootDir, ".env.local") });
  loadEnv({ path: path.join(rootDir, ".env") });
}

function summarizeByMonth(
  dailyPackages: ReturnType<typeof generateMockDataset>["dailyPackages"],
): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const month of getTargetMonths()) {
    const prefix = `${month.year}-${String(month.month).padStart(2, "0")}`;
    summary[month.code] = dailyPackages.filter((pkg) =>
      pkg.departure_date.startsWith(prefix),
    ).length;
  }
  return summary;
}

async function main(): Promise<void> {
  loadEnvFiles();

  const args = new Set(process.argv.slice(2));
  const isDryRun = args.has("--dry-run");
  const forceLogs = args.has("--force-logs");

  const dataset = generateMockDataset();
  const monthSummary = summarizeByMonth(dataset.dailyPackages);

  console.log("=== 하나투어(중화항공) Mock 시드 데이터 요약 ===");
  console.log(`- 대표상품(master_products): ${dataset.masterProducts.length}건`);
  console.log(`- 일자별 세부상품(daily_packages): ${dataset.dailyPackages.length}건`);
  console.log("- 월별 분포:", monthSummary);
  console.log(`- 초기 수집 이력(collect_logs): ${dataset.collectLogs.length}건`);

  if (isDryRun) {
    console.log("\n[--dry-run] 샘플 대표상품:");
    console.table(
      dataset.masterProducts.map((m) => ({
        master_code: m.master_code,
        min_price: m.min_price,
        rating: m.rating,
        title: m.title,
      })),
    );
    console.log("[--dry-run] 샘플 일자별 세부상품 (상위 5건):");
    console.table(
      dataset.dailyPackages.slice(0, 5).map((d) => ({
        master_code: d.master_code,
        detail_code: d.detail_code,
        departure_date: d.departure_date,
        price: d.price,
        booking_status: d.booking_status,
      })),
    );
    console.log("\n[--dry-run] Supabase 접속 없이 시뮬레이션을 완료했습니다.");
    return;
  }

  const supabase = createSupabaseAdminClient();

  console.log("\n1) master_products Upsert 중...");
  const { error: masterError } = await supabase
    .from("master_products")
    .upsert(dataset.masterProducts, { onConflict: "master_code" });

  if (masterError) {
    throw new Error(`master_products Upsert 실패: ${masterError.message}`);
  }
  console.log(`   -> ${dataset.masterProducts.length}건 Upsert 완료`);

  console.log("2) daily_packages 청크 Upsert 중...");
  const CHUNK_SIZE = 200;
  for (let i = 0; i < dataset.dailyPackages.length; i += CHUNK_SIZE) {
    const chunk = dataset.dailyPackages.slice(i, i + CHUNK_SIZE);
    const { error: dailyError } = await supabase
      .from("daily_packages")
      .upsert(chunk, {
        onConflict: "master_code,detail_code,departure_date",
      });

    if (dailyError) {
      throw new Error(
        `daily_packages Upsert 실패 (chunk ${i}~${i + chunk.length}): ${dailyError.message}`,
      );
    }
  }
  console.log(`   -> ${dataset.dailyPackages.length}건 Upsert 완료`);

  console.log("3) collect_logs 확인 및 적재 중...");
  let shouldInsertLogs = forceLogs;
  if (!shouldInsertLogs) {
    const { count, error: logCheckError } = await supabase
      .from("collect_logs")
      .select("id", { count: "exact", head: true })
      .eq("message", INITIAL_SEED_LOG_MESSAGE);

    if (logCheckError) {
      throw new Error(`collect_logs 조회 실패: ${logCheckError.message}`);
    }

    shouldInsertLogs = (count ?? 0) === 0;
  }

  if (shouldInsertLogs) {
    const { error: logInsertError } = await supabase
      .from("collect_logs")
      .insert(dataset.collectLogs);

    if (logInsertError) {
      throw new Error(`collect_logs 적재 실패: ${logInsertError.message}`);
    }
    console.log(`   -> ${dataset.collectLogs.length}건 로그 적재 완료`);
  } else {
    console.log(
      "   -> 초기 시드 로그가 이미 존재하여 중복 삽입을 건너뛰었습니다. (--force-logs로 강제 추가 가능)",
    );
  }

  console.log("\n시드 적재가 정상적으로 완료되었습니다.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n[ERROR] 시드 실행 중 오류 발생: ${message}`);
  process.exit(1);
});
