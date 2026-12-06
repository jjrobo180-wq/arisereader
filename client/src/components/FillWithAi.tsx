// "Fill with AI" (the owner, Dec 5, 2026): the button a plugin that can be filled shows at its top. It opens the
// reader for that plugin only (teacher-hub/HubImport.tsx `only`): a paste, a photo or a file goes into its list.
import { WandSparkles } from "lucide-react";

export function FillWithAiButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" onClick={onClick} aria-label={`Fill ${label} with AI`} title={`Fill ${label} with AI: paste, a photo or a file`} data-testid="fill-with-ai"
    className="fill-ai-btn inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(99,102,241,.28)] transition active:scale-[.97]"
    style={{ background: "linear-gradient(135deg, #8b5cf6, #6366f1)" }}>
    <WandSparkles className="h-4 w-4" aria-hidden />Fill with AI
  </button>;
}
