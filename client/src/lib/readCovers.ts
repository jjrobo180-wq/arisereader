// A 5-Minute Read's picture, from Arise's own server (server/newsPhotos.ts), which fetches it from Wikimedia once and
// keeps it. Faster than asking Wikimedia from every phone, and it works in the iPhone app, where Wikimedia's
// pictures could fail and leave the drawn stand-in (Dec 27, 2026).
import { API_BASE } from "@/lib/queryClient";
import { NEWS_COVER_VERSION, type NewsArticle } from "@shared/ariseNews";

export const readCover = (a: Pick<NewsArticle, "slug">, width: 500 | 960 = 500) =>
  `${API_BASE}/api/news/cover/${encodeURIComponent(a.slug)}?w=${width}&v=${NEWS_COVER_VERSION}`;
