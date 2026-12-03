// The SPED Exemplar Maker, opened from the Work Hub Lessons tab (Create with AI → SPED exemplar). It is the same
// tool that lives in the Math Lessons app (pages/SpedExemplarMaker.tsx), shown full screen here.
import { Suspense, lazy } from "react";
import { HubModal } from "./HubModal";
import "@/pages/mathLessons.css";

const Sped = lazy(() => import("@/pages/SpedExemplarMaker"));

export default function HubExemplarModal({ onClose }: { onClose: () => void }) {
  return (
    <HubModal title="SPED Exemplar Maker" size="full" onClose={onClose}>
      <div className="ml-root" style={{ minHeight: 0 }} data-testid="exemplar-sped">
        <main className="ml-main" style={{ padding: "0 0 24px" }}>
          <Suspense fallback={<p role="status">Loading…</p>}>{<Sped />}</Suspense>
        </main>
      </div>
    </HubModal>
  );
}
