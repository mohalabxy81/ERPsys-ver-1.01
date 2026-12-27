import { SignJWT, jwtVerify } from "jose";

export interface AccessTokenPayload {
  sub: string;
  tenantId: string;
  roleId: string;
  roleName: string;
  email: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "FATAL: JWT_ACCESS_SECRET must be set (>= 32 chars) in production."
      );
    }
    return new TextEncoder().encode("dev-only-erpsys-secret-key-min-32-chars!!");
  }
  return new TextEncoder().encode(secret);
}

export const CUSTOMER_JWT_ISSUER = "erpsys-customer-erp";
export const CUSTOMER_JWT_AUDIENCE = "erpsys-customer-users";
export const CUSTOMER_MFA_CHALLENGE_AUDIENCE = "erpsys-mfa-challenge";

export async function signMfaChallengeToken(sub: string, tenantId: string): Promise<string> {
  return new SignJWT({ tenantId, purpose: "mfa_challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(CUSTOMER_JWT_ISSUER)
    .setAudience(CUSTOMER_MFA_CHALLENGE_AUDIENCE)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(getJwtSecret());
}

export async function verifyMfaChallengeToken(token: string): Promise<{ sub: string; tenantId: string }> {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    issuer: CUSTOMER_JWT_ISSUER,
    audience: CUSTOMER_MFA_CHALLENGE_AUDIENCE,
  });
  if (!payload.sub || typeof payload.tenantId !== "string" || payload.purpose !== "mfa_challenge") {
    throw new Error("Invalid MFA challenge token");
  }
  return { sub: payload.sub, tenantId: payload.tenantId };
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({
    tenantId: payload.tenantId,
    roleId: payload.roleId,
    roleName: payload.roleName,
    email: payload.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(CUSTOMER_JWT_ISSUER)
    .setAudience(CUSTOMER_JWT_AUDIENCE)
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(getJwtSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    issuer: CUSTOMER_JWT_ISSUER,
    audience: CUSTOMER_JWT_AUDIENCE,
  });
  if (!payload.sub || typeof payload.tenantId !== "string") {
    throw new Error("Invalid access token payload");
  }
  return {
    sub: payload.sub,
    tenantId: payload.tenantId,
    roleId: String(payload.roleId || ""),
    roleName: String(payload.roleName || ""),
    email: String(payload.email || ""),
  };
}
