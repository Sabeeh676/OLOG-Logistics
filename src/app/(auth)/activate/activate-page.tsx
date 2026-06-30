"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PASSWORD_POLICY_HINT } from "@/lib/auth/password";

export default function ActivatePage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!token) {
      setInvalid(true);
      setValidating(false);
      return;
    }

    // Drop any existing session (e.g. system admin) so activation signs in the right user.
    void fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    });

    async function validate() {
      try {
        const res = await fetch(
          `/api/v1/auth/activate?token=${encodeURIComponent(token)}`,
          { credentials: "include", cache: "no-store" }
        );
        const data = await res.json();

        if (!res.ok || !data.success || !data.data.valid) {
          setInvalid(true);
          setError(data.error ?? data.data?.error ?? "Invalid activation link.");
          return;
        }

        setEmail(data.data.email);
        setName(data.data.name);
        setTenantName(data.data.tenantName);
      } catch {
        setInvalid(true);
        setError("Unable to validate activation link.");
      } finally {
        setValidating(false);
      }
    }

    void validate();
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ token, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Activation failed");
        return;
      }

      window.location.assign("/dashboard");
    } catch {
      setError("Unable to activate account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-white p-8 shadow-lg">
        <div className="mb-6 flex items-center gap-3">
          <Image
            src="/olog-logo.png"
            alt="OLOG Logistics"
            width={48}
            height={48}
            className="rounded-lg"
          />
          <div>
            <p className="text-lg font-bold text-navy">Activate Account</p>
            <p className="text-xs text-muted-foreground">OLOG Logistics Portal</p>
          </div>
        </div>

        {validating ? (
          <p className="text-sm text-muted-foreground">Validating your invitation…</p>
        ) : invalid ? (
          <div className="space-y-4">
            <p className="text-sm text-destructive">
              {error || "This activation link is invalid or has expired."}
            </p>
            <Link
              href="/login"
              className="inline-flex text-sm font-medium text-orange hover:underline"
            >
              Back to login
            </Link>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Welcome{name ? `, ${name}` : ""}! Set a password for{" "}
              <span className="font-medium text-navy">{email}</span>
              {tenantName ? ` at ${tenantName}` : ""}.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-navy">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  placeholder="Min. 12 characters"
                />
                <p className="mt-1 text-xs text-muted-foreground">{PASSWORD_POLICY_HINT}</p>
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-navy"
                >
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  minLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover disabled:opacity-60"
              >
                {loading ? "Activating…" : "Activate & Sign In"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
