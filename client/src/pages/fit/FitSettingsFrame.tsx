// Health & Fitness settings in a hub: the iPhone-style sheet, or, in Workouts' plain page (Dec 7, 2026), a page of
// its own with Done, like every other Workouts screen there (fitUi.tsx FitPagesCtx).
import { useContext, type ReactNode } from "react";
import { NativeSheet } from "@/components/NativeSheet";
import { Btn, FitPlainCtx, Sheet } from "./fitUi";

export function SettingsFrame({ title, onClose, testId, children }: { title: string; onClose: () => void; testId?: string; children: ReactNode }) {
  if (useContext(FitPlainCtx)) return <Sheet title={title} onClose={onClose} testId={testId} right={<Btn kind="soft" className="!min-h-10" onClick={onClose}>Done</Btn>}><div className="fit-native-plain">{children}</div></Sheet>;
  return <NativeSheet title={title} onClose={onClose} cancelLabel="" doneLabel="Done" testId={testId}>{children}</NativeSheet>;
}
