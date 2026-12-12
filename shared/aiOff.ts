// AI off (the owner, Dec 11, 2026): one switch, per account, for people who'd rather not use AI. With it on, every
// hub hides Arise Intelligence, Add with AI, meal photo estimates and the AI routine builder, and the server refuses
// the AI for that account (server/aiOff.ts), so nothing is ever sent to it. Automations (shared/automations.ts),
// templates and the built-in routine planner still do things for them, without AI.
export const AI_OFF = "ai_off";
export const AI_OFF_MESSAGE = "You switched the AI off. Turn it back on in ⋯ → AI, any time.";
