# SSO Roadmap — Google & Microsoft (Phase 2)

**Status:** Web + mobile SSO implemented. Configure OAuth env vars to enable login buttons.

---

## Current authentication

| Method | Status |
|--------|--------|
| Email + password | Production |
| Invite → `/activate` | Production |
| Google SSO (web + mobile) | Implemented (needs env) |
| Microsoft SSO (web + mobile) | Implemented (needs env) |
| Apple Sign-In | Not implemented |
| SMS OTP | Not implemented |

---

## Recommended approach (when client requests SSO)

### Option A — NextAuth / Auth.js (fastest for Next.js)

1. Add `@auth/core` or NextAuth v5 with Google + Microsoft providers
2. Map OAuth email to existing `User` row (same tenant)
3. Block auto-provision unless user was pre-invited (match FRD invite-only model)
4. Mobile: OAuth via `expo-auth-session` + deep link back to app

### Option B — Keycloak / Auth0 (FRD stack mention)

1. External IdP handles Google/Microsoft
2. OLOG API validates OIDC JWTs
3. Higher ops overhead; better for enterprise SSO at scale

---

## Implementation checklist (estimate: 2–4 weeks)

| Task | Effort |
|------|--------|
| Google OAuth app (Cloud Console) | Client IT |
| Microsoft Entra app registration | Client IT |
| Web login buttons + callback routes | Medium |
| Link OAuth identity to invited users only | Medium |
| Mobile OAuth flow (Expo) | Medium |
| MFA coexistence with SSO | Small |
| Audit log for SSO logins | Small |

---

## Security rules (must keep)

- **No public self-registration** — SSO must not create users unless invited
- **Tenant scoping** — OAuth user resolves to single tenant via email match
- **System admin** — separate bootstrap path; no Google login for platform admin unless configured

---

## Environment variables (future)

```bash
# Google
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Microsoft Entra ID
AZURE_AD_CLIENT_ID=
AZURE_AD_CLIENT_SECRET=
AZURE_AD_TENANT_ID=common

# Mobile redirect
MOBILE_OAUTH_REDIRECT_SCHEME=olog-field
```

---

## Client decision

Enable SSO only when:

1. Client has Google Workspace or Microsoft 365 for workforce
2. Pilot completed on email/password
3. IT can register OAuth apps and approve store privacy updates

Until then, document SSO as **Roadmap** in [FRD_TRACEABILITY.md](./FRD_TRACEABILITY.md).
