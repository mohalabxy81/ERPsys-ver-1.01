"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [tenantSlug, setTenantSlug] = useState("mimar-default");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (mfaChallengeToken) {
        const res = await fetch("/api/auth/mfa/login-complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mfaChallengeToken,
            ...(recoveryCode.trim() ? { recoveryCode: recoveryCode.trim() } : { totpCode: totpCode.trim() }),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "رمز التحقق الثنائي غير صحيح");
        } else {
          router.push("/");
          router.refresh();
        }
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantSlug, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "بيانات الدخول غير صحيحة");
      } else if (data.mfaRequired && data.mfaChallengeToken) {
        setMfaChallengeToken(data.mfaChallengeToken);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">تسجيل الدخول المؤسسي (Multi-Tenant)</h1>
      <p className="text-xs text-slate-500 mt-1">
        أدخل رمز الشركة وبريدك الإلكتروني وكلمة المرور للوصول إلى مساحة العمل المعزولة.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-sm">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
            {error}
          </div>
        )}
        {!mfaChallengeToken ? (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                رمز الشركة (Tenant Slug)
              </label>
              <input
                required
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                البريد الإلكتروني
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                كلمة المرور
              </label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-amber-50 text-amber-900 text-xs border border-amber-200">
              أدخل رمز التحقق الثنائي (6 أرقام) من تطبيق المصادقة أو استخدم أحد أكواد الاسترداد.
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">رمز التحقق (TOTP)</label>
              <input
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                maxLength={6}
                placeholder="123456"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">أو كود استرداد</label>
              <input
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="XXXXX-XXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
        >
          {loading ? "جاري التحقق..." : "دخول"}
        </button>
      </form>
    </div>
  );
}
