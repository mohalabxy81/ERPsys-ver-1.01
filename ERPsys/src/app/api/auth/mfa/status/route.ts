import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/tenant";
import { handleApiError } from "@/lib/api-error";
import { getUserMfaStatus } from "@/lib/auth/mfa";

export async function GET() {
  try {
    const session = await getSessionContext();
    const status = await getUserMfaStatus(session.tenantId, session.userId);
    return NextResponse.json(status);
  } catch (error) {
    return handleApiError(error, "تعذر جلب حالة التحقق الثنائي", "GET /api/auth/mfa/status");
  }
}
