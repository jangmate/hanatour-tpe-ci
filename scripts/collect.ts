import path from "node:path";
import { config as loadEnv } from "dotenv";
import type { AdapterMode } from "../lib/collector/hanatourAdapter";
import {
  type CollectProviderOption,
  isValidTargetMonth,
  runSafeCollect,
} from "../lib/collector/service";
import { getTargetMonths } from "../lib/constants";

function loadEnvFiles(): void {
  const rootDir = process.cwd();
  loadEnv({ path: path.join(rootDir, ".env.local") });
  loadEnv({ path: path.join(rootDir, ".env") });
}

function printUsage(): void {
  const validMonths = getTargetMonths()
    .map((m) => m.code)
    .join(", ");
  console.log(`
하나투어 · 노랑풍선 vs 모두투어 패키지 안전 분할 수집 CLI

사용법:
  npx tsx scripts/collect.ts --month=YYYYMM [옵션]

필수 인자:
  --month=YYYYMM                수집할 단일 월 (${validMonths})

선택 옵션:
  --provider=all|hanatour|modetour|ybtour  수집 대상 여행사 (기본: all)
  --master=CODE                            특정 대표상품 1개만 수집 (예: MAT1011, MODE-108464577, YB-CIP1107)
  --force                                  TTL(기본 30분) 중복 방지 무시하고 강제 갱신
  --mode=mock|live                         어댑터 모드 지정 (기본: 환경변수 HANATOUR_ADAPTER_MODE 또는 mock)
  --dry-run                                DB 쓰기 및 안전 대기(Jitter) 없이 실행 시뮬레이션
  --help, -h                               도움말 출력

예시:
  npx tsx scripts/collect.ts --month=202701
  npx tsx scripts/collect.ts --month=202701 --provider=ybtour --mode=live --dry-run
  npx tsx scripts/collect.ts --month=202701 --provider=modetour --force
  npx tsx scripts/collect.ts --month=202702 --master=YB-CIP1107 --force
`);
}

interface ParsedArgs {
  help: boolean;
  month: string | null;
  master: string | undefined;
  provider: CollectProviderOption;
  force: boolean;
  mode: AdapterMode | undefined;
  dryRun: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    help: false,
    month: null,
    master: undefined,
    provider: "all",
    force: false,
    mode: undefined,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else if (arg === "--force") {
      parsed.force = true;
    } else if (arg === "--dry-run") {
      parsed.dryRun = true;
    } else if (arg.startsWith("--month=")) {
      parsed.month = arg.slice("--month=".length).trim();
    } else if (arg === "--month" && argv[i + 1]) {
      parsed.month = argv[i + 1].trim();
      i += 1;
    } else if (arg.startsWith("--master=")) {
      parsed.master = arg.slice("--master=".length).trim() || undefined;
    } else if (arg === "--master" && argv[i + 1]) {
      parsed.master = argv[i + 1].trim() || undefined;
      i += 1;
    } else if (arg.startsWith("--provider=")) {
      const p = arg.slice("--provider=".length).trim().toLowerCase();
      if (
        p === "all" ||
        p === "hanatour" ||
        p === "modetour" ||
        p === "ybtour"
      ) {
        parsed.provider = p;
      } else {
        throw new Error(
          `지원하지 않는 --provider 값입니다: ${p} (all, hanatour, modetour, ybtour)`,
        );
      }
    } else if (arg.startsWith("--mode=")) {
      const m = arg.slice("--mode=".length).trim().toLowerCase();
      if (m === "mock" || m === "live") {
        parsed.mode = m;
      } else {
        throw new Error(`지원하지 않는 --mode 값입니다: ${m} (mock 또는 live)`);
      }
    }
  }

  return parsed;
}

async function main(): Promise<void> {
  loadEnvFiles();
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printUsage();
    return;
  }

  if (!args.month || !isValidTargetMonth(args.month)) {
    console.error(
      `[ERROR] 유효한 --month=YYYYMM 인자가 필요합니다. (가능한 값: ${getTargetMonths()
        .map((m) => m.code)
        .join(", ")})`,
    );
    printUsage();
    process.exit(1);
  }

  const result = await runSafeCollect({
    targetMonth: args.month,
    masterCode: args.master,
    provider: args.provider,
    force: args.force,
    mode: args.mode,
    dryRun: args.dryRun,
    trigger: "cli",
    onProgress: (msg) => console.log(msg),
  });

  console.log("\n=== 수집 결과 요약 ===");
  console.log(`- 상태: ${result.status}`);
  console.log(`- 모드: ${result.mode}`);
  console.log(`- 제공자: ${result.provider}`);
  console.log(`- 대상 월: ${result.targetMonth}`);
  if (result.masterCode) {
    console.log(`- 대상 대표상품: ${result.masterCode}`);
  }
  console.log(
    `- 수집 건수: 대표 ${result.fetchedMasters}건 / 세부 ${result.fetchedPackages}건`,
  );
  if (result.skippedMasters.length > 0) {
    console.log(`- TTL 스킵 상품: ${result.skippedMasters.join(", ")}`);
  }
  console.log(
    `- 안전 대기(Jitter) 합계: ${(result.totalDelayMs / 1000).toFixed(2)}초`,
  );
  console.log(`- 총 소요 시간: ${(result.durationMs / 1000).toFixed(2)}초`);
  console.log(`- 메시지: ${result.message}`);

  if (result.status === "blocked" || result.status === "error") {
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n[ERROR] CLI 수집 실행 중 예외 발생: ${message}`);
  process.exit(1);
});
