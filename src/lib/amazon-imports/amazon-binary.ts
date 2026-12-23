/** Prefix on amazon_import_captures.rawText for downloadable binary payloads. */
export const AMAZON_CAPTURE_B64_PREFIX = "OLOG_B64:";

export function encodeCaptureBlob(mime: string, base64: string): string {
  return `${AMAZON_CAPTURE_B64_PREFIX}${mime || "application/octet-stream"}:${base64}`;
}

export function decodeCaptureBlob(rawText: string | null): { mime: string; data: Buffer } | null {
  if (!rawText?.startsWith(AMAZON_CAPTURE_B64_PREFIX)) return null;
  const rest = rawText.slice(AMAZON_CAPTURE_B64_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep < 1) return null;
  const mime = rest.slice(0, sep);
  const b64 = rest.slice(sep + 1);
  if (!b64) return null;
  return { mime, data: Buffer.from(b64, "base64") };
}