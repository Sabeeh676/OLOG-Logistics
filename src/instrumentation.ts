/** Next.js boot hook — validates production environment before serving traffic. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { validateProductionEnvironment } = await import(
    "@/lib/env/validate-production"
  );

  validateProductionEnvironment({ exitOnFailure: true });
}
