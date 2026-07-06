/** Normalize a phone number for SMS (E.164). Defaults US +1 for 10-digit numbers. */
export function normalizePhoneForSms(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    return digits.length >= 10 ? `+${digits}` : null;
  }

  const digits = trimmed.replace(/\D/g, "");

  // Pakistan mobile: 03XXXXXXXXX → +923XXXXXXXXX
  if (digits.length === 11 && digits.startsWith("03")) {
    return `+92${digits.slice(1)}`;
  }
  // Pakistan mobile without leading 0: 3XXXXXXXXX (10 digits starting with 3)
  if (digits.length === 10 && digits.startsWith("3")) {
    return `+92${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("92")) {
    return `+${digits}`;
  }

  if (digits.length === 10) {
    return `+1${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+${digits}`;
  }
  if (digits.length >= 10) {
    return `+${digits}`;
  }

  return null;
}
