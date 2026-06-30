/** True when running a production deployment (explicit flag or NODE_ENV). */
export function isProductionDeploy(): boolean {
  return (
    process.env.IS_PRODUCTION === "true" ||
    process.env.NODE_ENV === "production"
  );
}

/** Local production pilot — real prod flags, relaxed URL/SMTP rules for localhost testing. */
export function isPilotMode(): boolean {
  return process.env.PILOT_MODE === "true";
}
