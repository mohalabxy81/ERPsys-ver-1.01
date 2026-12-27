import fs from "node:fs";
import path from "node:path";
import { generateEd25519KeyPair, generateTotpSecret } from "../packages/security/src/index.ts";

const keysDir = path.resolve("keys");
fs.mkdirSync(keysDir, { recursive: true });

const licenseKeys = generateEd25519KeyPair();
const updateKeys = generateEd25519KeyPair();
const ownerTotpSecret = generateTotpSecret();

fs.writeFileSync(path.join(keysDir, "license-private.pem"), licenseKeys.privateKeyPem, { mode: 0o600 });
fs.writeFileSync(path.join(keysDir, "license-public.pem"), licenseKeys.publicKeyPem, { mode: 0o644 });
fs.writeFileSync(path.join(keysDir, "update-private.pem"), updateKeys.privateKeyPem, { mode: 0o600 });
fs.writeFileSync(path.join(keysDir, "update-public.pem"), updateKeys.publicKeyPem, { mode: 0o644 });

console.log("Generated Ed25519 vendor signing key pairs in ./keys (GITIGNORED).");
console.log("License Key ID:", licenseKeys.keyId);
console.log("Update  Key ID:", updateKeys.keyId);
console.log("");
console.log("Copy ONLY the PUBLIC keys into Customer ERP environment variables:");
console.log("  - LICENSE_PUBLIC_KEY  <= keys/license-public.pem");
console.log("  - UPDATE_PUBLIC_KEY   <= keys/update-public.pem");
console.log("NEVER copy *-private.pem into any customer installation or Git repository!");
console.log("Sample TOTP MFA secret for Vendor Owner bootstrap (store in VENDOR_OWNER_TOTP_SECRET):", ownerTotpSecret);
