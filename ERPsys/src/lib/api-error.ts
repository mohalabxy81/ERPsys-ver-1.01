import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ForbiddenError, UnauthorizedError } from "@/lib/tenant";
import { LicenseReadOnlyError } from "@/lib/licensing/guard";
import { MfaRateLimitError, MfaStepUpRequiredError } from "@/lib/auth/mfa";

export function handleApiError(error: unknown, fallbackMessage: string, contextLabel: string) {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof MfaStepUpRequiredError) {
    return NextResponse.json(
      { error: error.message, mfaStepUpRequired: true },
      { status: 403 }
    );
  }
  if (error instanceof MfaRateLimitError) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }
  if (error instanceof LicenseReadOnlyError) {
    return NextResponse.json({ error: error.message, readOnlyMode: true }, { status: 402 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return NextResponse.json(
      { error: "السجل مكرر بالفعل — يرجى التحقق من الكود أو الرقم المرجعي" },
      { status: 409 }
    );
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "تنسيق البيانات المرسلة غير صالح" }, { status: 400 });
  }
  console.error(`${contextLabel}:`, error instanceof Error ? error.message : "Unknown error");
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
