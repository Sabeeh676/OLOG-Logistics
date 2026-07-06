import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest, ApiRequestError } from "@/api/client";
import {
  fetchOAuthProviders,
  signInWithOAuth,
  type OAuthProviderId,
  type OAuthProviderInfo,
} from "@/auth/oauth";
import { saveSession } from "@/auth/session";
import {
  assertMobileFieldEmployee,
  MOBILE_FIELD_EMPLOYEE_MESSAGE,
} from "@/auth/mobile-access";
import { hasMobileAppAccess } from "@/auth/permissions";
import { Button } from "@/components/ui/Button";
import { APP_NAME, COMPANY_NAME } from "@/constants/branding";
import { API_URL } from "@/config";
import { IS_PRODUCTION } from "@/env";
import { colors, radii, spacing } from "@/theme";
import type { LoginResponse, SessionUser } from "@/types/api";

type LoginScreenProps = {
  onLoggedIn: (session: {
    token: string;
    tenantId: string;
    user: SessionUser;
  }) => void;
};

type DeliveryOption = "auto" | "sms" | "email";

export function LoginScreen({ onLoggedIn }: LoginScreenProps) {
  const [step, setStep] = useState<
    "password" | "mfa" | "newPassword" | "forgotPassword"
  >("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [changeToken, setChangeToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [forgotDelivery, setForgotDelivery] = useState<DeliveryOption>("auto");
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<OAuthProviderInfo[]>([]);
  const [oauthLoading, setOauthLoading] = useState<OAuthProviderId | null>(null);
  const [apiReachable, setApiReachable] = useState<boolean | null>(null);

  const ssoAvailable = Platform.OS !== "web";

  useEffect(() => {
    let cancelled = false;

    void fetch(`${API_URL}/api/v1/health`, { method: "GET" })
      .then((response) => {
        if (!cancelled) setApiReachable(response.ok);
      })
      .catch(() => {
        if (!cancelled) setApiReachable(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void fetchOAuthProviders()
      .then(setOauthProviders)
      .catch(() => setOauthProviders([]));
  }, []);

  async function finishLogin(data: Extract<LoginResponse, { token: string }>) {
    if (!data.token) {
      throw new Error("Login succeeded but no session token was returned.");
    }

    if (!data.tenantId) {
      throw new Error(MOBILE_FIELD_EMPLOYEE_MESSAGE);
    }

    assertMobileFieldEmployee(data.user);

    if (data.user.permissions && !hasMobileAppAccess(data.user.permissions)) {
      throw new Error(
        "Your account does not have mobile field access. Ask your administrator to assign Driver or Dispatcher workforce roles."
      );
    }

    const session = {
      token: data.token,
      tenantId: data.tenantId,
      user: data.user,
    };

    await saveSession(session);
    onLoggedIn(session);
  }

  async function handlePasswordLogin() {
    setError("");
    setLoading(true);

    try {
      const data = await apiRequest<LoginResponse>("/api/v1/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });

      if ("mfaRequired" in data && data.mfaRequired) {
        setChallengeToken(data.challengeToken);
        setStep("mfa");
        return;
      }

      if ("mustChangePassword" in data && data.mustChangePassword) {
        setChangeToken(data.changeToken);
        setStep("newPassword");
        return;
      }

      await finishLogin(data as Extract<LoginResponse, { token: string }>);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed.";
      if (
        err instanceof TypeError &&
        /fetch|network request failed/i.test(message)
      ) {
        setError(
          `Cannot reach API at ${API_URL}. Start pilot:dev on your PC, use the same Wi‑Fi, and confirm the LAN IP in eas.json.`
        );
      } else if (err instanceof ApiRequestError && err.status === 401) {
        setError(
          "Invalid email or password. Use the same account that works on your PC."
        );
      } else if (err instanceof ApiRequestError && err.status === 403) {
        setError(err.message);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    setError("");
    setForgotSuccess("");
    setLoading(true);

    try {
      const data = await apiRequest<{ message: string }>("/api/v1/auth/forgot-password", {
        method: "POST",
        body: { email: email.trim(), delivery: forgotDelivery },
      });
      setForgotSuccess(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send temporary password.");
    } finally {
      setLoading(false);
    }
  }

  async function handleNewPasswordLogin() {
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const data = await apiRequest<Extract<LoginResponse, { token: string }>>(
        "/api/v1/auth/change-password-required",
        {
          method: "POST",
          body: { changeToken, password: newPassword },
        }
      );

      await finishLogin(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaLogin() {
    setError("");
    setLoading(true);

    try {
      const data = await apiRequest<Extract<LoginResponse, { token: string }>>(
        "/api/v1/auth/mfa/verify",
        {
          method: "POST",
          body: { challengeToken, code: mfaCode.trim() },
        }
      );

      await finishLogin(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuthLogin(provider: OAuthProviderId) {
    setError("");
    setOauthLoading(provider);

    try {
      const result = await signInWithOAuth(provider);

      if (result.kind === "mfa") {
        setEmail(result.email);
        setChallengeToken(result.challengeToken);
        setStep("mfa");
        return;
      }

      const session = {
        token: result.token,
        tenantId: result.tenantId,
        user: result.user,
      };
      assertMobileFieldEmployee(session.user);
      if (session.user.permissions && !hasMobileAppAccess(session.user.permissions)) {
        throw new Error(
          "Your account does not have mobile field access. Ask your administrator to assign Driver or Dispatcher workforce roles."
        );
      }
      await saveSession(session);
      onLoggedIn(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "SSO sign-in failed.");
    } finally {
      setOauthLoading(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.hero}>
        <View style={styles.heroAccent} />
        <Text style={styles.heroBrand}>{APP_NAME}</Text>
        <Text style={styles.heroCompany}>{COMPANY_NAME}</Text>
        <Text style={styles.heroTagline}>Field workforce · GPS time clock</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.subtitle}>
          {step === "mfa"
            ? "Enter your authenticator or backup code"
            : step === "newPassword"
              ? "Set a new password to replace your temporary one"
              : step === "forgotPassword"
                ? forgotSuccess
                  ? "Check your phone or email for a temporary password"
                  : "We'll text or email you a temporary password"
                : "Sign in to view shifts and clock in with GPS"}
        </Text>

        {step === "password" ? (
          <>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              placeholder="driver@company.com"
              style={styles.input}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="••••••••••••"
              style={styles.input}
            />
            <Pressable
              onPress={() => {
                setStep("forgotPassword");
                setError("");
                setForgotSuccess("");
              }}
            >
              <Text style={styles.forgotLink}>Forgot password?</Text>
            </Pressable>
          </>
        ) : step === "forgotPassword" ? (
          forgotSuccess ? (
            <Text style={styles.successText}>{forgotSuccess}</Text>
          ) : (
            <>
              <Text style={styles.label}>Work email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                placeholder="driver@company.com"
                style={styles.input}
              />
              <Text style={styles.label}>Send temporary password by</Text>
              <View style={styles.deliveryGroup}>
                {(
                  [
                    ["auto", "Text if available, else email"],
                    ["sms", "Text message (SMS)"],
                    ["email", "Email"],
                  ] as const
                ).map(([value, label]) => (
                  <Pressable
                    key={value}
                    onPress={() => setForgotDelivery(value)}
                    style={styles.deliveryOption}
                  >
                    <View
                      style={[
                        styles.deliveryRadio,
                        forgotDelivery === value && styles.deliveryRadioSelected,
                      ]}
                    />
                    <Text style={styles.deliveryLabel}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )
        ) : step === "newPassword" ? (
          <>
            <Text style={styles.label}>New password</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoComplete="new-password"
              placeholder="••••••••••••"
              style={styles.input}
            />
            <Text style={styles.label}>Confirm password</Text>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoComplete="new-password"
              placeholder="••••••••••••"
              style={styles.input}
            />
          </>
        ) : (
          <>
            <Text style={styles.label}>Authenticator code</Text>
            <TextInput
              value={mfaCode}
              onChangeText={setMfaCode}
              autoCapitalize="characters"
              autoComplete="one-time-code"
              placeholder="000000 or backup code"
              style={styles.input}
            />
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label={
            step === "mfa"
              ? "Verify & Sign In"
              : step === "newPassword"
                ? "Save & Continue"
                : step === "forgotPassword"
                  ? forgotSuccess
                    ? "Back to sign in"
                    : "Send temporary password"
                  : "Sign In"
          }
          onPress={() =>
            void (step === "password"
              ? handlePasswordLogin()
              : step === "newPassword"
                ? handleNewPasswordLogin()
                : step === "forgotPassword"
                  ? forgotSuccess
                    ? (() => {
                        setStep("password");
                        setForgotSuccess("");
                      })()
                    : handleForgotPassword()
                  : handleMfaLogin())
          }
          disabled={Boolean(oauthLoading)}
          loading={loading}
        />

        {step === "password" && ssoAvailable && oauthProviders.length > 0 ? (
          <View style={styles.ssoSection}>
            <Text style={styles.dividerText}>or continue with</Text>
            {oauthProviders.map((provider) => (
              <Pressable
                key={provider.id}
                style={[
                  styles.ssoButton,
                  oauthLoading === provider.id && styles.buttonDisabled,
                ]}
                disabled={Boolean(oauthLoading) || loading}
                onPress={() => void handleOAuthLogin(provider.id)}
              >
                {oauthLoading === provider.id ? (
                  <ActivityIndicator color={colors.navy} />
                ) : (
                  <Text style={styles.ssoButtonText}>
                    Sign in with {provider.label}
                  </Text>
                )}
              </Pressable>
            ))}
            <Text style={styles.ssoHint}>
              Use the same Google or Microsoft account invited to your company.
            </Text>
          </View>
        ) : null}

        {step === "mfa" || step === "forgotPassword" ? (
          <Pressable
            onPress={() => {
              setStep("password");
              setMfaCode("");
              setChallengeToken("");
              setForgotSuccess("");
              setError("");
            }}
          >
            <Text style={styles.backLink}>← Back to sign in</Text>
          </Pressable>
        ) : null}

        {!IS_PRODUCTION || API_URL.startsWith("http://") ? (
          <Text style={styles.apiHint}>
            API: {API_URL}
            {apiReachable === true
              ? " · connected"
              : apiReachable === false
                ? " · not reachable (rebuild APK if Chrome works)"
                : " · checking…"}
          </Text>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  hero: {
    backgroundColor: colors.navy,
    paddingTop: 72,
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.xxl,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  heroAccent: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.orange,
    opacity: 0.15,
  },
  heroBrand: {
    fontSize: 32,
    fontWeight: "700",
    color: colors.white,
  },
  heroCompany: {
    marginTop: spacing.xs,
    fontSize: 15,
    fontWeight: "600",
    color: colors.orange,
  },
  heroTagline: {
    marginTop: spacing.sm,
    fontSize: 14,
    color: "rgba(255,255,255,0.7)",
  },
  card: {
    marginTop: -spacing.xl,
    marginHorizontal: spacing.xl,
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: spacing.xxl,
  },
  subtitle: {
    marginBottom: spacing.xl,
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
    fontSize: 16,
    backgroundColor: colors.mutedBg,
    color: colors.foreground,
  },
  ssoSection: {
    marginTop: 20,
    gap: 10,
  },
  dividerText: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  ssoButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
    backgroundColor: colors.white,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  ssoButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  ssoHint: {
    fontSize: 11,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 16,
  },
  backLink: {
    marginTop: 16,
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
  },
  forgotLink: {
    marginTop: -8,
    marginBottom: spacing.lg,
    textAlign: "right",
    color: colors.orange,
    fontSize: 14,
    fontWeight: "600",
  },
  successText: {
    color: colors.navy,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
  deliveryGroup: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  deliveryOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  deliveryRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.border,
  },
  deliveryRadioSelected: {
    borderColor: colors.orange,
    backgroundColor: colors.orange,
  },
  deliveryLabel: {
    flex: 1,
    fontSize: 14,
    color: colors.navy,
  },
  error: {
    color: colors.danger,
    marginBottom: 8,
    fontSize: 14,
  },
  apiHint: {
    marginTop: 16,
    fontSize: 11,
    color: colors.muted,
    textAlign: "center",
  },
});
