import { unsubscribeNewsletterToken } from "@/lib/newsletter";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  try {
    await unsubscribeNewsletterToken(token);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("One-click newsletter unsubscribe failed",
      error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "Could not update email preferences" }, { status: 502 });
  }
}
