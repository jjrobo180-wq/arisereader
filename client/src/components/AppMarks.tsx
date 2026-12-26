// Brand marks for Arise's own premium plugins that live in the hub menus (the owner, Dec 1, 2026): a colored tile with a
// white symbol, like the Plugin Store's apps, so Arise Quizzes and Arise Messenger read as apps, not plain links.
// Sized by className (the tile); the symbol inside is a little smaller.
import { ClipboardCheck, MessagesSquare, type LucideIcon } from "lucide-react";

export const MARK_COLORS = { quizzes: ["#8b5cf6", "#5b21b6"], messenger: ["#6e5ae0", "#2563eb"] } as const;

function mark(Icon: LucideIcon, [from, to]: readonly [string, string], name: string) {
  const Mark = ({ className = "h-5 w-5" }: { className?: string }) => (
    <span className={`inline-grid shrink-0 place-items-center rounded-[28%] text-white shadow-sm ${className}`} style={{ background: `linear-gradient(145deg, ${from}, ${to})` }} aria-hidden data-app-mark={name}>
      <Icon className="h-[68%] w-[68%]" strokeWidth={2.3} />
    </span>
  );
  Mark.displayName = `${name}Mark`;
  return Mark;
}
export const QuizzesMark = mark(ClipboardCheck, MARK_COLORS.quizzes, "Quizzes");
export const MessengerMark = mark(MessagesSquare, MARK_COLORS.messenger, "Messenger");
