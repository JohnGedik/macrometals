import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/profile/"],
      disallow: [
        "/admin",
        "/api/",
        "/auth/",
        "/discussions/new",
        "/library",
        "/login",
        "/models/",
        "/newsletter/unsubscribe",
        "/profile",
        "/write",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
