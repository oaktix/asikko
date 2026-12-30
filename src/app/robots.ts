import type { MetadataRoute } from "next";

const SITE = "https://asikko.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Account areas, checkout handoffs, and internal routes. Trailing slashes keep
        // public pages such as /organizers and /professionals crawlable.
        disallow: [
          "/api/",
          "/dashboard/",
          "/organizer/",
          "/admin/",
          "/professional/",
          "/scan/",
          "/embed/",
          "/pay/",
          "/sites/",
          "/flexpay/rider/",
          "/group-orders/",
          "/gift/",
          "/tickets/transfer/",
          "/amplify/invite/",
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
