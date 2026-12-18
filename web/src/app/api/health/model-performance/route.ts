import { getPerformanceJobHealth } from "@/lib/model-performance-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { healthy } = await getPerformanceJobHealth();
    return Response.json({ status: healthy ? "healthy" : "unhealthy" }, {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Model performance health check failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ status: "unhealthy" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
