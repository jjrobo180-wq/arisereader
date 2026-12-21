// The city's pop-up card (Haven City, in Arise Reader and in the hubs).
import type { ReactNode } from "react";
import { X } from "lucide-react";

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="city-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"city-card" + (wide ? " wide" : "")}>
        <div className="city-card-head"><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close"><X /></button></div>
        {children}
      </div>
    </div>
  );
}
