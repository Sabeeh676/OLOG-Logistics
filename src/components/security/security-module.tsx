"use client";

import { Shield, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { PASSWORD_POLICY_HINT } from "@/lib/auth/password";
import type { UserSecuritySettings } from "@/lib/auth/types";

type SecurityModuleProps = {
  initialSecurity: UserSecuritySettings;
};

type MfaSetupState = {
  qrCodeDataUrl: string;
  secret: string;
  otpauthUri: string;
} | null;

export function SecurityModule({ initialSecurity }: SecurityModuleProps) {
  const [security, setSecurity] = useState(initialSecurity);
  const [setup, setSetup] = useState<MfaSetupState>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [mfaSaving, setMfaSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const startSetup = useCallback(async () => {
    setMfaSaving(true);
    setError("");
    setMessage("");
    setBackupCodes(null);
    try {
      const data = await apiClient<{
        qrCodeDataUrl: string;
        secret: string;
        otpauthUri: string;
        message: string;
      }>("/api/v1/auth/mfa/setup", { method: "POST" });
      setSetup({
        qrCodeDataUrl: data.qrCodeDataUrl,
        secret: data.secret,
        otpauthUri: data.otpauthUri,
      });
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start MFA setup.");
    } finally {
      setMfaSaving(false);
    }
  }, []);

  const confirmSetup = useCallback(async () => {
    setMfaSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{
        security: UserSecuritySettings;
        backupCodes: string[];
        message: string;
      }>("/api/v1/auth/mfa/confirm", {
        method: "POST",
        body: JSON.stringify({ code: confirmCode }),
      });
      setSecurity(data.security);
      setBackupCodes(data.backupCodes);
      setSetup(null);
      setConfirmCode("");
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to confirm MFA setup.");
    } finally {
      setMfaSaving(false);
    }
  }, [confirmCode]);

  const disableMfa = useCallback(async () => {
    setMfaSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{
        security: UserSecuritySettings;
        message: string;
      }>("/api/v1/auth/mfa/disable", {
        method: "POST",
        body: JSON.stringify({
          password: disablePassword,
          code: disableCode || undefined,
        }),
      });
      setSecurity(data.security);
      setDisablePassword("");
      setDisableCode("");
      setSetup(null);
      setBackupCodes(null);
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disable MFA.");
    } finally {
      setMfaSaving(false);
    }
  }, [disableCode, disablePassword]);

  const changePassword = useCallback(async () => {
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setPasswordSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ message: string }>("/api/v1/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setMessage(data.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change password.");
    } finally {
      setPasswordSaving(false);
    }
  }, [confirmPassword, currentPassword, newPassword]);

  const mfaActive = security.mfaEnabled && security.mfaVerifiedAt;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6 text-orange" />
          <h2 className="text-2xl font-bold tracking-tight text-navy">Account Security</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage authenticator MFA and update your password.
        </p>
      </div>

      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      ) : null}
      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      ) : null}

      <div className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-semibold text-navy">Authenticator app (TOTP)</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Use Google Authenticator, Microsoft Authenticator, or any TOTP app.
            </p>
            {mfaActive ? (
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                MFA active · {security.backupCodesRemaining} backup codes remaining
              </p>
            ) : security.setupPending ? (
              <p className="mt-2 text-xs font-medium text-amber-700">
                Setup started — confirm with a code to finish.
              </p>
            ) : null}
          </div>
          {mfaActive ? (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              Enabled
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              Disabled
            </span>
          )}
        </div>

        {!mfaActive && !setup ? (
          <button
            type="button"
            disabled={mfaSaving}
            onClick={() => void startSetup()}
            className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
          >
            {mfaSaving ? "Starting…" : "Set up authenticator"}
          </button>
        ) : null}

        {setup ? (
          <div className="space-y-4 rounded-lg border border-border bg-canvas p-4">
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              <p className="font-semibold">Use an authenticator app — not your phone camera or Google.</p>
              <p className="mt-1 text-xs text-amber-900/90">
                Open <strong>Google Authenticator</strong> or{" "}
                <strong>Microsoft Authenticator</strong> → Add account → Scan QR code.
                The regular camera app will only search the web and will not work.
              </p>
            </div>
            <p className="text-sm text-navy">
              After scanning, enter the 6-digit code from the app below.
            </p>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <Image
                src={setup.qrCodeDataUrl}
                alt="Authenticator QR code"
                width={220}
                height={220}
                className="rounded-lg border border-border bg-white"
                unoptimized
              />
              <div className="break-all text-xs text-muted-foreground">
                <p className="font-medium text-navy">Manual entry key</p>
                <p className="mt-1 text-amber-800">
                  If QR scan fails, tap “Enter a setup key” in the app and paste this:
                </p>
                <code className="mt-1 block rounded bg-white px-2 py-1 text-sm tracking-wide">
                  {setup.secret}
                </code>
                <p className="mt-1">Issuer: OLOG Logistics · use your sign-in email as the account name.</p>
              </div>
            </div>
            <label className="block text-sm">
              <span className="font-medium text-navy">Verification code</span>
              <input
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                className="mt-1 w-full max-w-xs rounded-lg border border-border px-3 py-2 text-sm tracking-widest"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mfaSaving || confirmCode.length !== 6}
                onClick={() => void confirmSetup()}
                className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {mfaSaving ? "Verifying…" : "Enable MFA"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetup(null);
                  setConfirmCode("");
                }}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {backupCodes ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-navy">Save these backup codes</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Each code works once if you lose access to your authenticator.
            </p>
            <div className="mt-3 grid gap-1 font-mono text-sm sm:grid-cols-2">
              {backupCodes.map((code) => (
                <span key={code}>{code}</span>
              ))}
            </div>
          </div>
        ) : null}

        {mfaActive ? (
          <div className="space-y-3 rounded-lg border border-border p-4">
            <p className="text-sm font-medium text-navy">Disable MFA</p>
            <input
              type="password"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <input
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value)}
              placeholder="Authenticator or backup code"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={mfaSaving || !disablePassword}
              onClick={() => void disableMfa()}
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-60"
            >
              {mfaSaving ? "Disabling…" : "Disable MFA"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-navy">Change password</h3>
        <p className="mt-1 text-sm text-muted-foreground">{PASSWORD_POLICY_HINT}</p>
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="font-medium text-navy">Current password</span>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-navy">New password</span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={12}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-navy">Confirm new password</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={12}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            disabled={passwordSaving}
            onClick={() => void changePassword()}
            className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
          >
            {passwordSaving ? "Updating…" : "Update password"}
          </button>
        </div>
      </div>
    </div>
  );
}
