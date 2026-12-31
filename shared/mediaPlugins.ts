// Audiobooks, Music, Radio, Study Podster and Arise Social: parts of Arise Podcasts that are their own plugins.
// Kept out of shared/superApps.ts, which every app loads at startup (tests/startup-size.test.ts).
import { SUPER_APPS, type SuperApp } from "./superApps";

/** Parts that used to be pages of Arise Podcasts, each its own plugin now (the owner, Dec 12, 2026: "take audio books,
 *  music, radio, study podster & social from the podcast plugin and make those its own plugins … change social from
 *  podcast to an actual social sharing platform"). Each opens as its own LifeHub section with only its own screen
 *  (client/src/components/super-apps/PodsterInDuo.tsx `only`); Social is Arise Social, for everyone's posts, photos,
 *  videos, polls, stories and messages, not podcast talk. They share the Podcasts account and what's saved in it. */
export type MediaPluginId = "audiobooks" | "music" | "radio" | "studypod" | "arisesocial";
export type MediaPlugin = { id: MediaPluginId; page: "books" | "music" | "radio" | "study" | "social"; name: string; icon: string; color: string; tagline: string; description: string; features: string[] };
export const MEDIA_PLUGINS: readonly MediaPlugin[] = [
  { id: "audiobooks", page: "books", name: "Arise Audiobooks", icon: "BookOpen", color: "#b45309", tagline: "Free classic audiobooks",
    description: "Thousands of free classic audiobooks, read by real people: pick a book, listen chapter by chapter, and pick up where you left off on any device.",
    features: ["Free classic audiobooks", "Chapter by chapter, with your place saved", "Sleep timer and speed", "Listen offline"] },
  // Arise Classical Music (the owner, Dec 31, 2026: "Change arise music to arise classical music").
  { id: "music", page: "music", name: "Arise Classical Music", icon: "Music", color: "#7c3aed", tagline: "Free classical music to play any time",
    description: "Free public domain recordings, from classical and jazz to blues and old-time favorites, to play while you work, study or relax.",
    features: ["Free public domain music", "Classical, jazz, blues and more", "Play in the background", "Keep playing while you use the rest of To Duo"] },
  { id: "radio", page: "radio", name: "Arise Radio", icon: "Radio", color: "#0891b2", tagline: "Live radio stations",
    description: "Live radio stations from around the world: music, talk, sports and news, streaming live.",
    features: ["Live stations from around the world", "Music, talk, sports and news", "Your favorite stations, one tap away", "Keeps playing in the background"] },
  { id: "studypod", page: "study", name: "Study Podster", icon: "GraduationCap", color: "#4f46e5", tagline: "Your notes, turned into an episode",
    description: "Paste or pick your notes and Study Podster turns them into a podcast episode you can listen to on the go: a quick way to review for a test or a meeting.",
    features: ["Your notes, read as an episode", "Review on a walk or a drive", "Pick the length", "Keep your study episodes"] },
  { id: "arisesocial", page: "social", name: "Arise Social", icon: "MessageCircle", color: "#e11d48", tagline: "Share posts, photos and stories with your people",
    description: "A social network for the Arise family: post what's going on with photos, videos and polls, share 24-hour stories, follow friends and family, comment and like, and message each other.",
    features: ["Posts with photos, videos and polls", "Stories that last 24 hours", "Follow, like, comment and repost", "Private messages"] },
];
export const MEDIA_PLUGIN_BY_ID = new Map<string, MediaPlugin>(MEDIA_PLUGINS.map((m) => [m.id, m]));
/** A media plugin as a SuperApp, for its header (its own name, no page strip). */
export const mediaAsApp = (m: MediaPlugin): SuperApp => ({ ...SUPER_APPS.find((a) => a.id === "podster")!, name: m.name, tagline: m.tagline, icon: m.icon, color: m.color, pickable: false });
