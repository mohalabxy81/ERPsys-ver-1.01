"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldOff, KeyRound, Copy } from "lucide-react";

interface MfaStatus {
  mfaEnabled: boolean;
  enrollmentPending: boolean;
  stepUpValid: boolean;
  lastVerifiedAt: string | null;
  remainingRecoveryCodes: number;
}

export function CustomerMfaPanel({
  lang,
  notify,
}: {
  lang: "ar" | "en";
  notify: (msg: string, type?: "ok" | "err") => void;
}) {
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrollData, setEnrollData] = useState<{ secretBase32: string; otpauthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/mfa/status");
      if (res.ok) setStatus(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/mfa/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setStatus(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function startEnroll() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/enroll", { method: "POST" });
      const data = await res.json();
      if (!res.ok) notify(data.error || t("تعذر بدء التفعيل", "Enrollment failed"), "err");
      else {
        setEnrollData(data);
        setRecoveryCodes(null);
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmEnroll() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totpCode }),
      });
      const data = await res.json();
      if (!res.ok) notify(data.error || t("فشل التأكيد", "Confirmation failed"), "err");
      else {
        setRecoveryCodes(data.recoveryCodes || []);
        setEnrollData(null);
        setTotpCode("");
        notify(t("تم تفعيل التحقق الثنائي بنجاح — احفظ أكواد الاسترداد الآن!", "MFA enabled — save your recovery codes now!"));
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyStepUp() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recoveryInput.trim() ? { recoveryCode: recoveryInput.trim() } : { totpCode: totpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) notify(data.error || t("فشل التحقق", "Verification failed"), "err");
      else {
        setTotpCode("");
        setRecoveryInput("");
        notify(t("تم توثيق الجلسة للعمليات الحساسة (Step-Up)", "Step-up verification confirmed"));
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function disableMfa() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: disablePassword,
          ...(recoveryInput.trim() ? { recoveryCode: recoveryInput.trim() } : { totpCode: totpCode.trim() }),
        }),
      });
      const data = await res.json();
      if (!res.ok) notify(data.error || t("تعذر إلغاء التفعيل", "Disable failed"), "err");
      else {
        setDisablePassword("");
        setTotpCode("");
        setRecoveryInput("");
        setRecoveryCodes(null);
        notify(t("تم إلغاء التحقق الثنائي", "MFA disabled"));
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-9 px-3 rounded-lg border border-slate-300 text-xs w-full bg-white text-slate-900";

  return (
    <div className="mt-6 rounded-xl border border-slate-200/80 p-4 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          {status?.mfaEnabled ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          ) : (
            <ShieldOff className="w-4 h-4 text-slate-400" />
          )}
          <span>{t("التحقق الثنائي (TOTP MFA)", "Two-Factor Authentication (TOTP MFA)")}</span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full font-semibold ${
            status?.mfaEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {loading
            ? "..."
            : status?.mfaEnabled
              ? t("مفعّل", "Enabled")
              : t("غير مفعّل", "Disabled")}
        </span>
      </div>

      <p className="text-slate-500">
        {t(
          "يحمي التحقق الثنائي عمليات الاستعادة والترحيل واستبدال الترخيص وتعديل الصلاحيات الحساسة. يتم تشفير السر بـ AES-256-GCM وتجزئة أكواد الاسترداد.",
          "Protects backup restore, migration, license recovery, and privilege changes. Secrets are AES-256-GCM encrypted and recovery codes are salted-hashed."
        )}
      </p>

      {!status?.mfaEnabled && !enrollData && (
        <button
          type="button"
          disabled={busy || loading}
          onClick={startEnroll}
          className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-2"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {t("بدء تفعيل التحقق الثنائي", "Enable TOTP MFA")}
        </button>
      )}

      {enrollData && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-3">
          <div className="font-semibold text-amber-900">
            {t("أضف هذا المفتاح في تطبيق المصادقة (Google / Microsoft Authenticator / Authy):", "Add this key to your Authenticator app:")}
          </div>
          <div className="flex items-center gap-2">
            <code className="px-2 py-1 rounded bg-white border border-amber-200 font-mono text-[11px] break-all">
              {enrollData.secretBase32}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(enrollData.secretBase32);
                notify(t("تم نسخ المفتاح", "Secret copied"));
              }}
              className="h-7 px-2 rounded bg-white border border-amber-300 text-amber-900 cursor-pointer"
              aria-label="Copy secret"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-[11px] text-amber-800 break-all font-mono">{enrollData.otpauthUri}</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder={t("أدخل الرمز المكوّن من 6 أرقام", "Enter 6-digit code")}
              maxLength={6}
              className="h-9 px-3 rounded-lg border border-amber-300 bg-white w-48"
            />
            <button
              type="button"
              disabled={busy}
              onClick={confirmEnroll}
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              {t("تأكيد وتفعيل", "Confirm & Activate")}
            </button>
          </div>
        </div>
      )}

      {recoveryCodes && recoveryCodes.length > 0 && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-2">
          <div className="font-bold text-emerald-900">
            {t("احفظ أكواد الاسترداد الآن — لن تظهر مرة أخرى (كل كود يُستخدم مرة واحدة):", "Save these single-use recovery codes now — they will not be shown again:")}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            {recoveryCodes.map((c) => (
              <div key={c} className="px-2 py-1 rounded bg-white border border-emerald-200 text-center">
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {status?.mfaEnabled && (
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">{t("حالة Step-Up", "Step-Up Status")}</div>
              <div className="font-bold mt-0.5">
                {status.stepUpValid ? t("موثّق حالياً", "Valid") : t("يتطلب إعادة تحقق", "Required")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-slate-500">{t("أكواد الاسترداد المتبقية", "Recovery Codes Left")}</div>
              <div className="font-bold mt-0.5">{status.remainingRecoveryCodes}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              className={inputCls}
              placeholder={t("رمز TOTP (6 أرقام)", "TOTP code (6 digits)")}
              value={totpCode}
              maxLength={6}
              onChange={(e) => setTotpCode(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder={t("أو كود استرداد", "Or recovery code")}
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={verifyStepUp}
              className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
            >
              {t("تأكيد Step-Up", "Verify Step-Up")}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="password"
              className="h-9 px-3 rounded-lg border border-slate-300 text-xs w-60 bg-white text-slate-900"
              placeholder={t("كلمة المرور الحالية لإلغاء MFA", "Current password to disable MFA")}
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
            />
            <button
              type="button"
              disabled={busy || !disablePassword}
              onClick={disableMfa}
              className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {t("إلغاء التحقق الثنائي", "Disable MFA")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
