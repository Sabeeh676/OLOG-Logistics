import type { UserRole } from "@/lib/auth/types";

export const SESSION_COOKIE = "olog_session";
export const TENANT_COOKIE = "olog_tenant_id";
export const CSRF_COOKIE = "olog_csrf";
export const CSRF_HEADER = "x-csrf-token";

/** Routes restricted to root system administrators only. */
export const SYSTEM_ADMIN_ROUTE_PREFIXES = [
  "/admin/tenants",
  "/admin/audit",
] as const;

/** Mock tenant fixtures for Phase 2 development. */
export const MOCK_TENANTS = [
  {
    id: "550e8400-e29b-41d4-a716-446655440001",
    name: "OLOG Demo Logistics",
    slug: "olog-demo",
  },
  {
    id: "550e8400-e29b-41d4-a716-446655440002",
    name: "Acme Freight Co.",
    slug: "acme-freight",
  },
] as const;

export type MockUser = {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  tenantId: string | null;
};

/** Mock credentials — replace with Keycloak/Auth0 in production. */
export const MOCK_USERS: MockUser[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    email: "sysadmin@olog.com",
    password: "Olog@2026!",
    name: "Alex System",
    role: "SYSTEM_ADMIN",
    tenantId: null,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    email: "admin@olog-demo.com",
    password: "Olog@2026!",
    name: "Jordan Admin",
    role: "COMPANY_ADMIN",
    tenantId: MOCK_TENANTS[0].id,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    email: "supervisor@olog-demo.com",
    password: "Olog@2026!",
    name: "Sam Supervisor",
    role: "SUPERVISOR",
    tenantId: MOCK_TENANTS[0].id,
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    email: "driver@olog-demo.com",
    password: "Olog@2026!",
    name: "Taylor Driver",
    role: "EMPLOYEE",
    tenantId: MOCK_TENANTS[0].id,
  },
];

/** Routes that require an authenticated session. */
export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/employees",
  "/schedules",
  "/shift-marketplace",
  "/communications",
  "/vehicle-inspections",
  "/settings",
  "/admin",
] as const;

/** Routes accessible without authentication. */
export const PUBLIC_ROUTES = ["/", "/login", "/activate", "/forgot-password"] as const;

/** Auth APIs that set or clear the session — never slide/refresh cookies on these. */
export const AUTH_SESSION_MUTATION_API_PREFIXES = [
  "/api/v1/auth/login",
  "/api/v1/auth/logout",
  "/api/v1/auth/activate",
  "/api/v1/auth/mfa/verify",
  "/api/v1/auth/change-password-required",
] as const;

/** API routes that skip tenant header requirement. */
export const TENANT_EXEMPT_API_PREFIXES = [
  "/api/v1/health",
  "/api/v1/auth/login",
  "/api/v1/auth/logout",
  "/api/v1/auth/me",
  "/api/v1/auth/roles",
  "/api/v1/auth/activate",
  "/api/v1/auth/mfa/verify",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/change-password-required",
  "/api/v1/auth/oauth",
  "/api/v1/auth/security",
  "/api/v1/auth/password",
  "/api/v1/cron",
  "/api/v1/admin",
] as const;
