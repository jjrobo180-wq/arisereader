// Plain names for plugins (the owner, Dec 29, 2026: names must say what a plugin is; "Yes Rename them all"). The
// Plugin Store (shared/pluginStore.ts) and every hub's own menus and app lists (Members.tsx SECTION_INFO,
// TeacherHub.tsx, shared/hubTabGroups.ts) show these, so a plugin has one name everywhere. Small on purpose: the
// hubs load it first.
export const CLEAR_NAMES: Record<string, { name: string; tagline?: string }> = {
  // The owner (Dec 29, 2026): "Yes Rename them all", the names he had kept too.
  "Arise Standby": { name: "Night Clock & Sleep Sounds" },
  "Arise Intelligence": { name: "AI Assistant (Ari)" },
  "TTS Buddy": { name: "Read-Aloud Worksheets" },
  "Money": { name: "Budget & Money" },
  "Arise Wiki": { name: "Wikipedia Feed" },
  "Arise Movies": { name: "Movie & Show Trailers" },
  "Wartime": { name: "World War II, Day by Day" },
  "Family Safety": { name: "Family Location Sharing" },
  "Drive": { name: "Photo & File Storage" },
  "Drop": { name: "Send Files to Your Devices" },
  "Mindset": { name: "Daily Mindset Cards" },
  "Prep": { name: "Repeating Prep Checklist" },
  "Coach": { name: "Teaching Coach" },
  "Focus": { name: "Focus Timer" },
  "Polls": { name: "Family Polls" },
  "Kitchen": { name: "Meal Planner & Groceries" },
  "Para Team": { name: "Paraprofessional Team" },
  "Arise Local": { name: "Local Places & Reviews" },
  "Recovery": { name: "Workout Recovery" },
  "Steps": { name: "Step Counter" },
  "Water": { name: "Water Tracker" },
  "Medicine": { name: "Medicine Tracker" },
  "Fasting": { name: "Fasting Timer" },
  "Trips": { name: "Trip Planner" },
  "Relationships": { name: "Relationship Tips" },
  "Arise Classroom": { name: "Homeschool Classroom" },
  "Book Store": { name: "Free Classic Books" },
  "Minutes": { name: "Service Minutes Log" },
  "Lists": { name: "Lists: Reading, Watch & Bucket" },
};

/** A plugin's name as people see it, in the store and in every hub. */
export const plainName = (name: string) => CLEAR_NAMES[name]?.name ?? name;
