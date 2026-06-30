/** Next.js boot hook — validates production environment before serving traffic. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // `next build` loads instrumentation; skip strict env checks until the server runs.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }

  const { validateProductionEnvironment } = await import(
    "@/lib/env/validate-production"
  );

  validateProductionEnvironment({ exitOnFailure: true });
}
