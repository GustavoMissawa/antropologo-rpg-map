import { getDb } from "../db";
import { cleanupDemo } from "./player-server";
import { cleanupCaller, verifyCleanupCaller } from "./demo-cleanup-auth";

export const demoCleanupPath = "/api/internal/demo-cleanup";

function response(status: number, headers: HeadersInit = {}) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function runDailyDemoCleanup(
  request: Request,
  binding: D1Database | undefined,
  caller = cleanupCaller,
  verify = verifyCleanupCaller,
) {
  if (request.method !== "POST") return response(405, { Allow: "POST" });
  let runId: string | null = null;
  try {
    runId = await verify(request.headers.get("authorization"), caller);
    if (!runId) return response(401);
    if (!binding) throw new Error("D1 unavailable");
    await cleanupDemo(Date.now(), getDb(binding));
    console.info("demo_cleanup_complete", { runId });
    return response(204);
  } catch (error) {
    console.error("demo_cleanup_failed", { runId, reason: error instanceof Error ? error.name : "unknown" });
    return response(503);
  }
}
