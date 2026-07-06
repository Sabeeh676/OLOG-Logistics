"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { getMutationHeaders } from "@/lib/api/client";

type DeliveryOption = "auto" | "sms" | "email";

function unwrapApiPayload<T>(body: { data?: T } & T): T {
  return (body.data ?? body) as T;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [delivery, setDelivery] = useState<DeliveryOption>("auto");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: getMutationHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), delivery }),
      });

      const body = await res.json();
      const data = unwrapApiPayload<{ message: string }>(body);

      if (!res.ok) {
        setError(body.error ?? "Could not process your request.");
        return;
      }

      setSuccess(data.message);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3">
            <Image
              src="/olog-logo.png"
              alt="OLOG Logistics"
              width={48}
              height={48}
              className="rounded-md"
            />
            <p className="text-lg font-bold text-navy">OLOG Logistics</p>
          </div>

          <h2 className="text-2xl font-bold text-navy">Forgot your password?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We&apos;ll send a temporary password by text or email. After you sign in,
            you&apos;ll choose a new password.
          </p>

          {success ? (
            <div className="mt-8 space-y-4">
              <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {success}
              </p>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-navy">
                  Work email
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

              <fieldset>
                <legend className="text-sm font-medium text-navy">Send temporary password by</legend>
                <div className="mt-2 space-y-2">
                  <label className="flex items-center gap-2 text-sm text-navy">
                    <input
                      type="radio"
                      name="delivery"
                      value="auto"
                      checked={delivery === "auto"}
                      onChange={() => setDelivery("auto")}
                    />
                    Text message if available, otherwise email
                  </label>
                  <label className="flex items-center gap-2 text-sm text-navy">
                    <input
                      type="radio"
                      name="delivery"
                      value="sms"
                      checked={delivery === "sms"}
                      onChange={() => setDelivery("sms")}
                    />
                    Text message (SMS)
                  </label>
                  <label className="flex items-center gap-2 text-sm text-navy">
                    <input
                      type="radio"
                      name="delivery"
                      value="email"
                      checked={delivery === "email"}
                      onChange={() => setDelivery("email")}
                    />
                    Email
                  </label>
                </div>
              </fieldset>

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
                {loading ? "Sending…" : "Send temporary password"}
              </button>

              <p className="text-center text-sm text-muted-foreground">
                <Link href="/login" className="text-orange hover:underline">
                  ← Back to sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
