import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "crypto";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { env } from "@/lib/env";

const APP_NAME = "OLOG Logistics";
const SECRET_PREFIX = "mfa1:";

function getEncryptionKey(): Buffer {
  const secret = env.auth.jwtSecret || "olog-dev-secret-change-in-production";
  return createHmac("sha256", secret).update("mfa-secret-encryption-v1").digest();
}

export function encryptTotpSecret(plainSecret: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainSecret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${SECRET_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptTotpSecret(stored: string): string | null {
  if (!stored.startsWith(SECRET_PREFIX)) {
    return null;
  }

  const parts = stored.slice(SECRET_PREFIX.length).split(":");
  if (parts.length !== 3) {
    return null;
  }

  const [ivPart, tagPart, dataPart] = parts;

  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    const data = Buffer.from(dataPart, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      "utf8"
    );
  } catch {
    return null;
  }
}

/** Legacy hex secrets from the pre-TOTP toggle cannot be used for verification. */
export function resolveTotpSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.startsWith(SECRET_PREFIX)) {
    return decryptTotpSecret(stored);
  }
  if (/^[a-f0-9]{40}$/i.test(stored)) {
    return null;
  }
  return stored;
}

export function generateTotpSecret(): string {
  return generateSecret();
}

export function buildOtpAuthUri(email: string, secret: string): string {
  return generateURI({
    issuer: APP_NAME,
    label: email,
    secret,
  });
}

export async function buildQrCodeDataUrl(otpauthUri: string): Promise<string> {
  return QRCode.toDataURL(otpauthUri, { margin: 1, width: 220 });
}

export async function verifyTotpCode(
  secret: string,
  code: string
): Promise<boolean> {
  const normalized = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return false;
  }

  const result = await verify({ secret, token: normalized });
  return result.valid;
}
