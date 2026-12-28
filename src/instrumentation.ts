/** Next lo ejecuta una vez al arrancar el servidor. Solo en producción, para no gastar cupo al desarrollar. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { checkSources } = await import("./lib/lookup/check");
  // Sin await: la app atiende de inmediato y el resultado llega después a los logs.
  void checkSources();
}
