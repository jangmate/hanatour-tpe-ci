import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export interface SupabaseEnvStatus {
  hasUrl: boolean;
  hasAnonKey: boolean;
  hasServiceRoleKey: boolean;
  isReadyForRead: boolean;
  isReadyForWrite: boolean;
}

function isConfiguredValue(
  value: string | undefined,
  placeholderFragments: string[],
): boolean {
  const trimmed = value?.trim();
  if (!trimmed) {
    return false;
  }

  return !placeholderFragments.some((fragment) => trimmed.includes(fragment));
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const hasUrl = isConfiguredValue(process.env.NEXT_PUBLIC_SUPABASE_URL, [
    "your-project-id",
  ]);
  const hasAnonKey = isConfiguredValue(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ["your-anon-key"],
  );
  const hasServiceRoleKey = isConfiguredValue(
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    ["your-service-role-key"],
  );

  return {
    hasUrl,
    hasAnonKey,
    hasServiceRoleKey,
    isReadyForRead: hasUrl && hasAnonKey,
    isReadyForWrite: hasUrl && hasServiceRoleKey,
  };
}

/**
 * 읽기 전용 서버 클라이언트 (Anon Key + RLS SELECT 정책)
 */
export function createSupabaseServerClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL 또는 NEXT_PUBLIC_SUPABASE_ANON_KEY가 설정되지 않았습니다. .env.local 파일을 확인해 주세요.",
    );
  }

  return createClient<Database>(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * 쓰기/수집 전용 서버·CLI 클라이언트 (Service Role Key, RLS 우회)
 * 절대 클라이언트 컴포넌트에 노출하지 마세요.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL 또는 SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다. .env.local 파일을 확인해 주세요.",
    );
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
