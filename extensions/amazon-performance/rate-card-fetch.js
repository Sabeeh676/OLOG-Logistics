const AGREEMENTS_URL =
  "https://logistics.amazon.com/business-administration/profile/agreements/api/get-agreements?agreementType=rate-card";
const MAX_BYTES = 5 * 1024 * 1024;

export async function fetchRateCardPdfBytes() {
  const meta = await fetch(AGREEMENTS_URL, { credentials: "include", redirect: "follow" });
  if (meta.status === 401 || meta.status === 403) {
    throw new Error("Amazon refused the rate card agreements page. Sign in to logistics.amazon.com.");
  }
  if (!meta.ok) throw new Error(`Amazon agreements page answered HTTP ${meta.status}.`);
  const json = await meta.json().catch(() => null);
  const url = json?.data?.agreementDocumentContent;
  if (!url || typeof url !== "string") {
    throw new Error("Amazon did not return a rate card link for this account.");
  }
  const pdf = await fetch(url, { credentials: "omit", redirect: "follow" });
  if (!pdf.ok) throw new Error("The rate card PDF could not be downloaded.");
  const buffer = await pdf.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 8 || bytes[0] !== 0x25 || bytes[1] !== 0x50) {
    throw new Error("Amazon returned something that is not a PDF.");
  }
  if (bytes.length > MAX_BYTES) throw new Error("The rate card PDF is too large.");
  const nameMatch = url.match(/amzn1\.flex\.provider\.v1\.[0-9a-f-]{36}\.pdf/i);
  const fileName = nameMatch ? nameMatch[0] : "rate-card.pdf";
  return { fileName, bytes };
}