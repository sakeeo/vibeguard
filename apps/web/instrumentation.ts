export async function register(): Promise<void> {
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  if (process.env["VIBEGUARD_NO_WORKER"] === "1") return;
  const { startBackground } = await import("./lib/context");
  await startBackground();
}
