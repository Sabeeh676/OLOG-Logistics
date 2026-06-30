/**
 * Client-safe production flag for browser bundles.
 * Set NEXT_PUBLIC_IS_PRODUCTION=true in production builds (must match IS_PRODUCTION).
 */
export function isClientProductionDeploy(): boolean {
  return process.env.NEXT_PUBLIC_IS_PRODUCTION === "true";
}
