import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  type CollectProviderOption,
  isValidTargetMonth,
  runSafeCollect,
} from "@/lib/collector/service";
import { getSupabaseEnvStatus } from "@/lib/supabase/server";

export const maxDuration = 60;

interface CollectRequestBody {
  targetMonth?: unknown;
  masterCode?: unknown;
  provider?: unknown;
  force?: unknown;
  passcode?: unknown;
}

function verifyPasscode(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      ok: false,
      message: "GET 메서드는 지원하지 않습니다. POST /api/collect를 사용해 주세요.",
    },
    { status: 405, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const expectedPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (!expectedPasscode) {
    return NextResponse.json(
      {
        ok: false,
        code: "PASSCODE_NOT_CONFIGURED",
        message:
          "서버 환경변수 ADMIN_PASSCODE가 설정되지 않아 수집 API가 잠겨 있습니다.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const envStatus = getSupabaseEnvStatus();
  if (!envStatus.isReadyForWrite) {
    return NextResponse.json(
      {
        ok: false,
        code: "SUPABASE_WRITE_NOT_CONFIGURED",
        message:
          "SUPABASE_SERVICE_ROLE_KEY가 설정되지 않아 DB에 수집 결과를 저장할 수 없습니다.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: CollectRequestBody = {};
  try {
    body = (await request.json()) as CollectRequestBody;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_BODY",
        message: "요청 본문이 올바른 JSON 형식이 아닙니다.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const headerPasscode = request.headers.get("x-admin-passcode")?.trim() ?? "";
  const bodyPasscode =
    typeof body.passcode === "string" ? body.passcode.trim() : "";
  const providedPasscode = headerPasscode || bodyPasscode;

  if (!providedPasscode || !verifyPasscode(providedPasscode, expectedPasscode)) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_PASSCODE",
        message: "수집 비밀번호(ADMIN_PASSCODE)가 올바르지 않습니다.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawMonth =
    typeof body.targetMonth === "string" ? body.targetMonth.trim() : "";
  if (!isValidTargetMonth(rawMonth)) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_MONTH",
        message:
          "targetMonth는 YYYYMM 형식의 유효한 단일 월 코드여야 합니다.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const masterCode =
    typeof body.masterCode === "string" && body.masterCode.trim()
      ? body.masterCode.trim()
      : undefined;
  const rawProvider =
    typeof body.provider === "string" ? body.provider.trim() : "all";
  const provider: CollectProviderOption =
    rawProvider === "hanatour" ||
    rawProvider === "modetour" ||
    rawProvider === "ybtour"
      ? rawProvider
      : "all";
  const force = body.force === true;

  const result = await runSafeCollect({
    targetMonth: rawMonth,
    masterCode,
    provider,
    force,
    trigger: "api",
  });

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
