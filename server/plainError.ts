// What a person sees when a route fails on our side (a 500). A route's own sentence for people
// ("Could not create parent account.") still shows. A crash's own words ("relation x does not exist",
// "Cannot read properties of undefined", "no Resend API key") can name tables, files or keys, so
// those become one plain line. The full error still goes to the server log where the route logs it.
export const PLAIN_SERVER_ERROR = "Something went wrong on our side. Try again.";

const TECHNICAL = /undefined|null\b|NaN|is not a function|cannot read|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|relation|column|constraint|violates|syntax|JSON|token|fetch failed|status code|supabase|postgres|\bSQL\b|api key|secret|stack|TypeError|ReferenceError|RangeError|duplicate key|timeout|socket|permission denied|row-level|PGRST|\bat\s+\S+\s+\(/i;

export function plainError(err: unknown, fallback = PLAIN_SERVER_ERROR): string {
  const message = typeof err === "string" ? err : String((err as any)?.message ?? "");
  const text = message.trim();
  if (!text || text.length > 160) return fallback;
  if (!/^[A-Z]/.test(text)) return fallback;
  if (/["`{}<>\\/()_=\[\]|]/.test(text)) return fallback;
  if (TECHNICAL.test(text)) return fallback;
  return text;
}
