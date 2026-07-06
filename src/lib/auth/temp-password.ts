import { randomInt } from "crypto";

const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Readable temporary password (no ambiguous 0/O/1/I). */
export function generateTemporaryPassword(length = 8): string {
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += CHARSET[randomInt(0, CHARSET.length)];
  }
  return value;
}
