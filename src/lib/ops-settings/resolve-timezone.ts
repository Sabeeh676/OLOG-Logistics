const TIMEZONE_PLACEHOLDERS = new Set(["company_default", "use_company_default", "default"]);

const FALLBACK_TIMEZONE = "America/New_York";

function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Settings UI stores "company_default" on stations — never pass that to Intl. */
export function resolveStationTimezone(
  stationTimezone: string | undefined,
  companyTimezone: string | undefined
): string {
  const company = resolveCompanyTimezone(companyTimezone);
  const raw = String(stationTimezone ?? "").trim().toLowerCase();
  if (!raw || TIMEZONE_PLACEHOLDERS.has(raw)) {
    return company;
  }
  const original = String(stationTimezone).trim();
  return isValidIanaTimeZone(original) ? original : company;
}

export function resolveCompanyTimezone(companyTimezone: string | undefined): string {
  const raw = String(companyTimezone ?? "").trim();
  if (!raw || TIMEZONE_PLACEHOLDERS.has(raw.toLowerCase())) {
    return FALLBACK_TIMEZONE;
  }
  return isValidIanaTimeZone(raw) ? raw : FALLBACK_TIMEZONE;
}