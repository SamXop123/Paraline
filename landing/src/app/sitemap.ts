import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

type Entry = {
  path: string;
  priority: number;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
};

// Date of the last substantive content update. Update when page content changes.
const LAST_MODIFIED = new Date("2026-12-19");

const ENTRIES: Entry[] = [
  { path: "/", priority: 1.0, changeFrequency: "weekly" },
  { path: "/themes", priority: 0.9, changeFrequency: "monthly" },
  { path: "/lyrics", priority: 0.9, changeFrequency: "monthly" },
  { path: "/installation", priority: 0.8, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.8, changeFrequency: "monthly" },
  { path: "/settings", priority: 0.7, changeFrequency: "monthly" },
  { path: "/requirements", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return ENTRIES.map((entry) => ({
    url: absoluteUrl(entry.path),
    lastModified: LAST_MODIFIED,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}