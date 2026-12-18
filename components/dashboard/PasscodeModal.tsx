"use client";

import { useEffect, useState } from "react";

interface PasscodeModalProps {
  open: boolean;
  errorMessage: string | null;
  pendingLabel: string | null;
  hasStoredPasscode: boolean;
  onSubmit: (passcode: string, remember: boolean) => void;
  onClearStored: () => void;
  onClose: () => void;
}

export function PasscodeModal({
  open,
  errorMessage,
  pendingLabel,
  hasStoredPasscode,
  onSubmit,
  onClearStored,
  onClose,
}: PasscodeModalProps) {
  const [passcode, setPasscode] = useState("");
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="수집 비밀번호 입력"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              수집 API 보호 인증
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              수집 비밀번호 입력
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            닫기
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-slate-600">
          {pendingLabel
            ? `${pendingLabel} 수집을 실행하려면 `
            : "수집 API(/api/collect)를 호출하려면 "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
            .env.local
          </code>
          에 설정한 <strong className="font-semibold">ADMIN_PASSCODE</strong>를
          입력해 주세요. 한 번 기억해 두면 다음부터 원클릭으로 실행됩니다.
        </p>

        {errorMessage && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {errorMessage}
          </div>
        )}

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = passcode.trim();
            if (!trimmed) return;
            onSubmit(trimmed, remember);
            setPasscode("");
          }}
        >
          <div>
            <label
              htmlFor="admin-passcode-input"
              className="block text-xs font-semibold text-slate-700"
            >
              비밀번호 (ADMIN_PASSCODE)
            </label>
            <input
              id="admin-passcode-input"
              type="password"
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="비밀번호를 입력하세요"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>이 브라우저에 기억하기 (다음부터 비밀번호 생략)</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {hasStoredPasscode ? (
              <button
                type="button"
                onClick={() => {
                  onClearStored();
                  setPasscode("");
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                저장된 비밀번호 삭제
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={!passcode.trim()}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pendingLabel ? "인증 후 수집 실행" : "저장"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
