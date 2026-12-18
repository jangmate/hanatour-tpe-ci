import path from "node:path";
import { config as loadEnv } from "dotenv";
import { generateMockDataset, INITIAL_SEED_LOG_MESSAGE } from "../lib/mockData";
import { createSupabaseAdminClient } from "../lib/supabase/server";

function loadEnvFiles(): void {
  const rootDir = process.cwd();
  loadEnv({ path: path.join(rootDir, ".env.local") });
  loadEnv({ path: path.join(rootDir, ".env") });
}

async function main(): Promise<void> {
  loadEnvFiles();

  const isDryRun = process.argv.includes("--dry-run");
  const mockMasterCodes = generateMockDataset().masterProducts.map(
    (m) => m.master_code,
  );

  console.log("=== Mock 시드 데이터 정리 대상 ===");
  console.log(`- 대표상품 코드: ${mockMasterCodes.join(", ")}`);
  console.log(`- 시드 로그 메시지: ${INITIAL_SEED_LOG_MESSAGE}`);

  if (isDryRun) {
    console.log("\n[--dry-run] 실제 삭제 없이 종료합니다.");
    return;
  }

  const supabase = createSupabaseAdminClient();

  const { data: deletedMasters, error: masterError } = await supabase
    .from("master_products")
    .delete()
    .in("master_code", mockMasterCodes)
    .select("master_code");

  if (masterError) {
    throw new Error(`Mock 대표상품 삭제 실패: ${masterError.message}`);
  }

  const { data: deletedLogs, error: logError } = await supabase
    .from("collect_logs")
    .delete()
    .eq("message", INITIAL_SEED_LOG_MESSAGE)
    .select("id");

  if (logError) {
    throw new Error(`Mock 수집 로그 삭제 실패: ${logError.message}`);
  }

  console.log(
    `\n정리 완료: Mock 대표상품 ${deletedMasters?.length ?? 0}건 (연결된 일자별 상품 CASCADE 삭제), Mock 로그 ${deletedLogs?.length ?? 0}건 삭제됨.`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n[ERROR] Mock 정리 중 오류 발생: ${message}`);
  process.exit(1);
});
