// The Advisory Challenge kit and the prizes, shared by the Reader page (pages/TeacherReader.tsx) and the Arise Reader
// plugin in the hubs (components/reader-plugin), so both say the same thing.

/** What students can win, for parents: the same three prizes the school announced. */
export const PRIZES: Array<{ title: string; when: string; detail: string }> = [
  { title: "Pizza party", when: "Fri, Nov 20", detail: "For the advisory with the most points in the Advisory Challenge (Oct 20 – Nov 19)." },
  { title: "DoorDash food", when: "Each month", detail: "For the top reader on the monthly leaderboard." },
  { title: "AirPods", when: "End of the year", detail: "For the top reader of the whole school year." },
];

/** The Advisory Challenge page for teachers: how it works, the printables, how to run it, and standings. */
export const KIT: Array<{ title: string; detail: string; href: string; action: string; download?: boolean }> = [
  { title: "Hallway poster", detail: "Letter size. Hang it by the door and in the hallway.", href: "/advisory-kit/poster.html", action: "Open and print" },
  { title: "Student login papers", detail: "4 per page, with a QR code. Cut on the dashed lines.", href: "/advisory-kit/login-handout.html", action: "Open and print" },
  { title: "Advisory slide", detail: "Show it in advisory. Opens full size to present or save as PDF.", href: "/advisory-kit/slide.html", action: "Open slide" },
  { title: "Slide for Google Slides", detail: "A PowerPoint file. Upload it to Google Drive and open with Google Slides.", href: "/advisory-kit/advisory-challenge-slide.pptx", action: "Download", download: true },
];
export const HOW_TO = [
  "Show the slide in advisory and explain the prize: the advisory with the most points on Nov 19 wins a pizza party on Fri, Nov 20.",
  "Hand out the login papers. Students sign in with their student number as username and password, then pick a new password.",
  "Hang the poster where your advisory will see it.",
  "Every quiz a student passes (70% or more) adds the book's points to their advisory. Points count from Oct 20.",
  "Check the standings in Leaderboard and cheer your advisory on. Students see their advisory's place when they sign in.",
];
