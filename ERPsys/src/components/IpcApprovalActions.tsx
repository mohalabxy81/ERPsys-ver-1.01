"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function IpcApprovalActions({
  ipcId,
  currentStatus,
}: {
  ipcId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function transition(nextStatus: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/commercial/ipcs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ipcId, approvalStatus: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر تحديث الحالة");
      } else {
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        {currentStatus === "DRAFT" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => transition("SUBMITTED")}
            className="px-2 py-0.5 text-[11px] rounded bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer"
          >
            تقديم
          </button>
        )}
        {(currentStatus === "SUBMITTED" || currentStatus === "REVIEWED") && (
          <>
            {currentStatus === "SUBMITTED" && (
              <button
                type="button"
                disabled={loading}
                onClick={() => transition("REVIEWED")}
                className="px-2 py-0.5 text-[11px] rounded bg-indigo-100 text-indigo-800 hover:bg-indigo-200 cursor-pointer"
              >
                مراجعة
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => transition("APPROVED")}
              className="px-2 py-0.5 text-[11px] rounded bg-blue-100 text-blue-800 hover:bg-blue-200 cursor-pointer"
            >
              اعتماد
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => transition("REJECTED")}
              className="px-2 py-0.5 text-[11px] rounded bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
            >
              رفض
            </button>
          </>
        )}
        {currentStatus === "APPROVED" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => transition("PAID")}
            className="px-2 py-0.5 text-[11px] rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer"
          >
            تسجيل الصرف
          </button>
        )}
      </div>
      {error && <span className="text-[10px] text-rose-600">{error}</span>}
    </div>
  );
}
