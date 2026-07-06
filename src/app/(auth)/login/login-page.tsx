"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const DEMO_ACCOUNTS = [
  { email: "sysadmin@olog.com", role: "System Administrator" },
  { email: "admin@olog-demo.com", role: "Company Administrator" },
  { email: "supervisor@olog-demo.com", role: "Supervisor" },
  { email: "driver@olog-demo.com", role: "Employee / Driver" },
];

type LoginPageProps = {
  showDemoAccounts?: boolean;
};

type LoginSuccess = {
  user: { name: string };
  token?: string;
  tenantId?: string | null;
};

type LoginPasswordResult =
  | { mfaRequired: true; challengeToken: string; message?: string }
  | { mustChangePassword: true; changeToken: string; message?: string }
  | (LoginSuccess & { mfaRequired?: false; mustChangePassword?: false });

function unwrapApiPayload<T>(body: { data?: T } & T): T {
  return (body.data ?? body) as T;
}

type OAuthProviderInfo = {
  id: "google" | "microsoft";
  label: string;
};

export default function LoginPage({ showDemoAccounts = false }: LoginPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") ?? "/dashboard";

  const [step, setStep] = useState<"password" | "mfa" | "newPassword">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [changeToken, setChangeToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<OAuthProviderInfo[]>([]);

  useEffect(() => {
    const urlError = searchParams.get("error");
    if (urlError) {
      setError(urlError);
    }

    const mfaChallenge = searchParams.get("mfa_challenge");
    const mfaEmail = searchParams.get("email");
    if (mfaChallenge) {
      setChallengeToken(mfaChallenge);
      if (mfaEmail) setEmail(mfaEmail);
      setStep("mfa");
    }
  }, [searchParams]);

  useEffect(() => {
    void fetch("/api/v1/auth/oauth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const data = body?.data ?? body;
        if (data?.providers?.length) {
          setOauthProviders(data.providers);
        }
      })
      .catch(() => undefined);
  }, []);

  async function completeLogin(data: LoginSuccess) {
    router.push(redirect);
    router.refresh();
    void data;
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const normalizedEmail = email.trim();
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: normalizedEmail, password }),
      });

      const body = await res.json();
      const data = unwrapApiPayload<LoginPasswordResult>(body);

      if (!res.ok) {
        setError(
          body.error ??
            (res.status === 401
              ? "Invalid email or password."
              : "Login failed.")
        );
        return;
      }

      if ("mfaRequired" in data && data.mfaRequired && data.challengeToken) {
        setChallengeToken(data.challengeToken);
        setStep("mfa");
        return;
      }

      if ("mustChangePassword" in data && data.mustChangePassword && data.changeToken) {
        setChangeToken(data.changeToken);
        setStep("newPassword");
        return;
      }

      if ("user" in data) {
        await completeLogin(data);
        return;
      }

      setError("Login succeeded but the server returned an unexpected response.");
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleNewPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/change-password-required", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ changeToken, password: newPassword }),
      });

      const body = await res.json();
      const data = unwrapApiPayload<LoginSuccess>(body);

      if (!res.ok) {
        setError(body.error ?? "Could not update password.");
        return;
      }

      await completeLogin(data);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ challengeToken, code: mfaCode }),
      });

      const body = await res.json();
      const data = unwrapApiPayload<LoginSuccess>(body);

      if (!res.ok) {
        setError(body.error ?? "Verification failed");
        return;
      }

      await completeLogin(data);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function startOAuth(provider: OAuthProviderInfo["id"]) {
    const target = `/api/v1/auth/oauth/${provider}?redirect=${encodeURIComponent(redirect)}`;
    window.location.href = target;
  }

  function fillDemo(accountEmail: string) {
    setEmail(accountEmail);
    setPassword("Olog@2026!");
    setStep("password");
    setChallengeToken("");
    setMfaCode("");
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="hidden w-1/2 flex-col justify-between bg-navy p-12 text-navy-foreground lg:flex">
        <div className="flex items-center gap-4">
          <Image
            src="/olog-logo.png"
            alt="OLOG Logistics"
            width={64}
            height={64}
            className="rounded-lg"
          />
          <div>
            <p className="text-2xl font-bold">OLOG Logistics</p>
            <p className="text-sm text-white/60">Workforce Management Platform</p>
          </div>
        </div>

        <div>
          <h1 className="text-3xl font-bold leading-tight">
            Enterprise workforce operations, built for scale.
          </h1>
          <p className="mt-4 max-w-md text-white/70">
            Schedule teams, track compliance, manage shifts, and coordinate fleet
            inspections — all in one multi-tenant SaaS platform.
          </p>
        </div>

        <p className="text-xs text-white/40">
          © {new Date().getFullYear()} OLOG Logistics. All rights reserved.
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Image
              src="/olog-logo.png"
              alt="OLOG Logistics"
              width={48}
              height={48}
              className="rounded-md"
            />
            <p className="text-lg font-bold text-navy">OLOG Logistics</p>
          </div>

          <h2 className="text-2xl font-bold text-navy">
            {step === "mfa"
              ? "Verify your identity"
              : step === "newPassword"
                ? "Set your password"
                : "Sign in"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {step === "mfa"
              ? "Enter the 6-digit code from your authenticator app or a backup code."
              : step === "newPassword"
                ? "Replace your temporary password before continuing."
                : "Access your tenant dashboard"}
          </p>

          {step === "password" ? (
            <form onSubmit={handlePasswordSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-navy">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-orange focus:ring-2 focus:ring-orange/20"
                  placeholder="you@company.com"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-navy">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-orange hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-orange focus:ring-2 focus:ring-orange/20"
                  placeholder="••••••••"
                />
              </div>

              {error ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {loading ? "Signing in…" : "Sign In"}
              </button>

              {oauthProviders.length > 0 ? (
                <div className="space-y-3 pt-2">
                  <div className="relative text-center text-xs text-muted-foreground">
                    <span className="bg-canvas px-2">or continue with</span>
                    <div className="absolute inset-x-0 top-1/2 -z-10 border-t border-border" />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {oauthProviders.map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => startOAuth(provider.id)}
                        className="rounded-lg border border-border bg-white py-2.5 text-sm font-medium text-navy transition-colors hover:bg-muted"
                      >
                        {provider.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    SSO works for invited accounts only (Deputy-style).
                  </p>
                </div>
              ) : null}
            </form>
          ) : step === "newPassword" ? (
            <form onSubmit={handleNewPasswordSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-navy">
                  New password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-orange focus:ring-2 focus:ring-orange/20"
                />
              </div>
              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-navy">
                  Confirm password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-orange focus:ring-2 focus:ring-orange/20"
                />
              </div>

              {error ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover disabled:opacity-60"
              >
                {loading ? "Saving…" : "Save & Continue"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="mfaCode" className="block text-sm font-medium text-navy">
                  Authenticator code
                </label>
                <input
                  id="mfaCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm tracking-widest outline-none transition-shadow focus:border-orange focus:ring-2 focus:ring-orange/20"
                  placeholder="000000 or backup code"
                />
              </div>

              {error ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover disabled:opacity-60"
              >
                {loading ? "Verifying…" : "Verify & Sign In"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("password");
                  setMfaCode("");
                  setChallengeToken("");
                  setError("");
                }}
                className="w-full text-sm text-muted-foreground hover:text-navy"
              >
                ← Back to sign in
              </button>
            </form>
          )}

          {showDemoAccounts && step === "password" ? (
            <div className="mt-8 rounded-xl border border-border bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Seeded accounts (after npm run db:seed) · password: Olog@2026!
              </p>
              <ul className="mt-3 space-y-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <li key={account.email}>
                    <button
                      type="button"
                      onClick={() => fillDemo(account.email)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                    >
                      <span className="font-medium text-navy">{account.role}</span>
                      <span className="text-xs text-muted-foreground">{account.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            <Link href="/" className="text-orange hover:underline">
              ← Back to home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
