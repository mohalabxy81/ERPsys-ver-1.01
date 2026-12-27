import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import {
  isDevelopmentRuntime,
  isLocalhostHeader,
  readArchitectureSnapshot,
} from "@/lib/dev/architecture-guard";

export async function GET(req: NextRequest) {
  // Completely unreachable outside local development (behaves as non-existent route).
  if (!isDevelopmentRuntime()) {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!isLocalhostHeader(host)) {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  try {
    // Only authenticated SystemAdmin can view architecture internals even in dev.
    await requirePermission("admin:manage");

    const snapshot = readArchitectureSnapshot();
    if (!snapshot) {
      return NextResponse.json(
        { error: "ملف architecture-graph.json غير موجود. أعد تشغيل محلل المعمارية." },
        { status: 404 }
      );
    }

    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر تحميل بيانات المعمارية",
      "GET /api/dev/architecture"
    );
  }
}
