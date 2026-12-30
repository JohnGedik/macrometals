import { sendDailyNewsletter } from "@/lib/newsletter";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "Cron authentication is not configured" }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const result = await sendDailyNewsletter();
    return Response.json({ status: "completed", ...result }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    console.error("Daily newsletter delivery failed", detail);
    return Response.json({ error: "Daily newsletter delivery failed", detail }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
