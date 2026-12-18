-- =============================================================================
-- 하나투어(중화항공) 패키지 일자별 상품가 비교 웹 앱 - Supabase PostgreSQL 스키마
-- Supabase SQL Editor에서 여러 번 재실행해도 안전하도록 멱등(idempotent)하게 작성되었습니다.
-- =============================================================================

-- 1. updated_at 자동 갱신 트리거 함수
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. 대표상품 테이블 (master_products)
CREATE TABLE IF NOT EXISTS public.master_products (
  master_code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  city_cd TEXT NOT NULL DEFAULT 'TPE',
  airline_cd TEXT NOT NULL DEFAULT 'CI',
  min_price INTEGER,
  rating NUMERIC(3, 2),
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. 일자별 세부 판매상품 테이블 (daily_packages)
CREATE TABLE IF NOT EXISTS public.daily_packages (
  id BIGSERIAL PRIMARY KEY,
  master_code TEXT NOT NULL REFERENCES public.master_products(master_code) ON DELETE CASCADE,
  detail_code TEXT NOT NULL,
  departure_date DATE NOT NULL,
  duration TEXT NOT NULL,
  price INTEGER NOT NULL,
  booking_status TEXT NOT NULL,
  flight_info TEXT,
  product_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_daily_packages_master_detail_date UNIQUE (master_code, detail_code, departure_date)
);

-- 4. 수집 이력 테이블 (collect_logs)
CREATE TABLE IF NOT EXISTS public.collect_logs (
  id BIGSERIAL PRIMARY KEY,
  target_month TEXT NOT NULL,
  master_code TEXT REFERENCES public.master_products(master_code) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'blocked', 'error')),
  fetched_count INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. 조회 성능을 위한 인덱스
CREATE INDEX IF NOT EXISTS idx_daily_packages_departure_date
  ON public.daily_packages (departure_date);

CREATE INDEX IF NOT EXISTS idx_daily_packages_master_date
  ON public.daily_packages (master_code, departure_date);

CREATE INDEX IF NOT EXISTS idx_daily_packages_status_price
  ON public.daily_packages (booking_status, price);

CREATE INDEX IF NOT EXISTS idx_collect_logs_month_created
  ON public.collect_logs (target_month, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_collect_logs_master_created
  ON public.collect_logs (master_code, created_at DESC);

-- 6. updated_at 트리거 등록
DROP TRIGGER IF EXISTS trg_master_products_set_updated_at ON public.master_products;
CREATE TRIGGER trg_master_products_set_updated_at
  BEFORE UPDATE ON public.master_products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_daily_packages_set_updated_at ON public.daily_packages;
CREATE TRIGGER trg_daily_packages_set_updated_at
  BEFORE UPDATE ON public.daily_packages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. Row Level Security (RLS) 설정
-- - anon / authenticated 역할: 공개 읽기(SELECT)만 허용
-- - INSERT / UPDATE / DELETE: 서버 Route Handler(/api/collect) 및 로컬 CLI(scripts/seed.ts, scripts/collect.ts)에서
--   SUPABASE_SERVICE_ROLE_KEY(RLS 우회)로만 수행
ALTER TABLE public.master_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collect_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on master_products" ON public.master_products;
CREATE POLICY "Allow public read access on master_products"
  ON public.master_products
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on daily_packages" ON public.daily_packages;
CREATE POLICY "Allow public read access on daily_packages"
  ON public.daily_packages
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on collect_logs" ON public.collect_logs;
CREATE POLICY "Allow public read access on collect_logs"
  ON public.collect_logs
  FOR SELECT
  TO anon, authenticated
  USING (true);
