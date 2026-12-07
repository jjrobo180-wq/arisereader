// "Good evening, J" at the top of Docs, Slides, Sheets and Design (client/src/components/office/OfficeGreeting.tsx).
export function greetingFor(hour: number, name: string): string {
  const part = hour < 5 ? "evening" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const first = name.trim().split(/\s+/)[0] || "";
  return first ? `Good ${part}, ${first}` : `Good ${part}`;
}
