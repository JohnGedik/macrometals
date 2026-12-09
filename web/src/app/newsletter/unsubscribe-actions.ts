"use server";

import { redirect } from "next/navigation";
import { unsubscribeNewsletterToken } from "@/lib/newsletter";

export async function unsubscribeNewsletterAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const removed = await unsubscribeNewsletterToken(token);
  redirect(`/newsletter/unsubscribe?token=${encodeURIComponent(token)}&status=${removed ? "done" : "invalid"}`);
}
