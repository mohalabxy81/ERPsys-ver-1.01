export interface ZatcaQrInput {
  sellerName: string;
  vatNumber: string;
  timestampIso: string;
  invoiceTotal: string;
  vatTotal: string;
}

function encodeTlvTag(tag: number, value: string): Buffer {
  let valBuf = Buffer.from(value, "utf8");
  if (valBuf.length > 255) {
    valBuf = valBuf.subarray(0, 255);
  }
  return Buffer.concat([
    Buffer.from([tag]),
    Buffer.from([valBuf.length]),
    valBuf,
  ]);
}

/**
 * Encodes ZATCA Phase 1/2 Base64 TLV QR payload (Tags 1..5).
 */
export function buildZatcaTlvQr(input: ZatcaQrInput): string {
  const tlv = Buffer.concat([
    encodeTlvTag(1, input.sellerName),
    encodeTlvTag(2, input.vatNumber),
    encodeTlvTag(3, input.timestampIso),
    encodeTlvTag(4, input.invoiceTotal),
    encodeTlvTag(5, input.vatTotal),
  ]);
  return tlv.toString("base64");
}

/**
 * Decodes Base64 TLV QR payload back into key/value tags for verification.
 */
export function decodeZatcaTlvQr(base64Payload: string): Record<number, string> {
  const buf = Buffer.from(base64Payload, "base64");
  const result: Record<number, string> = {};
  let offset = 0;

  while (offset < buf.length) {
    const tag = buf[offset];
    const length = buf[offset + 1];
    const value = buf.subarray(offset + 2, offset + 2 + length).toString("utf8");
    result[tag] = value;
    offset += 2 + length;
  }

  return result;
}
