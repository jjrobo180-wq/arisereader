// Haven City's shops in Arise Reader: Velocity Motors and Paws & Pals, paid with Reader Coins. Arise Reader only:
// the hubs' Haven City keeps them closed (shared/city/hubCity.ts), and the To Do app leaves this file out
// (script/todoBundle.mjs).
import { useEffect, useState } from "react";
import { Car, Heart, PawPrint } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { openPetCare, PET_PERSONALITIES } from "@/lib/pets";
import { CARS, SHOP_CARS, carFor, type CarId } from "@shared/city/drive";
import { Sheet } from "@/game/city/CitySheet";

type World = { economy: { wallet: number }; state: { purchased: string[]; equipped: { car?: string; pet?: string }; lostPets?: string[] } };
type Props = { kind: "dealer" | "petshop"; headers: () => Record<string, string>; onClose: () => void; onChanged: () => void };

const PETS: { id: string; name: string; price: number }[] = [
  { id: "pet-dog", name: "Club Pup", price: 450 }, { id: "pet-cat", name: "Club Cat", price: 450 }, { id: "pet-pig", name: "Puddle Pig", price: 500 },
  { id: "pet-penguin", name: "Pip Penguin", price: 550 }, { id: "pet-koala", name: "Kiki Koala", price: 600 }, { id: "pet-bunny", name: "Club Bunny", price: 650 },
  { id: "pet-parrot", name: "Rio Parrot", price: 650 }, { id: "pet-deer", name: "Daisy Deer", price: 650 }, { id: "pet-fox", name: "Fable Fox", price: 700 },
  { id: "pet-panda", name: "Poppy Panda", price: 750 }, { id: "pet-elephant", name: "Ellie Elephant", price: 800 }, { id: "pet-lion", name: "Leo Lion", price: 900 },
];

export default function CityShop({ kind, ...rest }: Props) {
  return kind === "dealer" ? <Dealer {...rest} /> : <PetShop {...rest} />;
}

function useWorld(headers: () => Record<string, string>) {
  const [world, setWorld] = useState<World | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch(API_BASE + "/api/avatar-world", { headers: headers(), cache: "no-store" }).then(async (r) => { const d = await r.json(); if (r.ok) setWorld(d); else setMsg(d.message || "Could not load the shop."); }).catch(() => setMsg("Could not load the shop."));
  }, [headers]);
  const post = async (path: string, body: object, done: string) => {
    setBusy(true); setMsg("");
    try {
      const r = await fetch(API_BASE + path, { method: "POST", headers: headers(), body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message || "That didn't work.");
      setWorld(d); setMsg(done); return true;
    } catch (e: any) { setMsg(e?.message || "That didn't work."); return false; } finally { setBusy(false); }
  };
  return { world, busy, msg, post };
}

function Dealer({ headers, onClose, onChanged }: { headers: () => Record<string, string>; onClose: () => void; onChanged: () => void }) {
  const { world, busy, msg, post } = useWorld(headers);
  const owned = new Set(world?.state.purchased ?? []);
  const current = carFor(world?.state.equipped.car);
  const list: CarId[] = ["car-starter", ...SHOP_CARS];
  return (
    <Sheet title="Velocity Motors" onClose={onClose} wide>
      <p className="city-small">Buy cars with Reader Coins you earn by reading. You have <b className="city-coins">{world ? world.economy.wallet : "…"} coins</b>.</p>
      <div className="city-grid">
        {list.map((id) => {
          const c = CARS[id];
          const mine = id === "car-starter" || owned.has(id);
          const using = current === id;
          return (
            <div key={id} className={"city-item" + (using ? " on" : "")}>
              <Car /><b>{c.name}</b>
              <span className="city-small">{c.blurb}</span>
              <span className="city-stats">Top speed {Math.round(c.top * 2.24)} mph · Acceleration {"●".repeat(Math.round(c.accel / 3))}</span>
              {using ? <span className="city-tag">Driving this</span>
                : mine ? <button type="button" className="city-btn" disabled={busy} onClick={async () => { if (await post("/api/avatar-world/customize", { action: "equip", slot: "car", itemId: id === "car-starter" ? "car-none" : id }, `Now driving the ${c.name}.`)) onChanged(); }}>Drive this</button>
                  : <button type="button" className="city-btn" disabled={busy || !world || world.economy.wallet < c.price} onClick={async () => { if (await post("/api/avatar-world/purchase", { itemId: id }, `You bought the ${c.name}!`)) onChanged(); }}>Buy · {c.price} coins</button>}
            </div>
          );
        })}
      </div>
      {msg && <p className="city-msg" role="status">{msg}</p>}
    </Sheet>
  );
}

function PetShop({ headers, onClose, onChanged }: { headers: () => Record<string, string>; onClose: () => void; onChanged: () => void }) {
  const { world, busy, msg, post } = useWorld(headers);
  const owned = new Set(world?.state.purchased ?? []);
  const lost = new Set(world?.state.lostPets ?? []);
  const current = world?.state.equipped.pet;
  return (
    <Sheet title="Paws & Pals" onClose={onClose} wide>
      <p className="city-small">Adopt a pet to walk with you around the city. Keep it happy with food, treats and walks. You have <b className="city-coins">{world ? world.economy.wallet : "…"} coins</b>.</p>
      <div className="city-row" style={{ marginBottom: 12 }}><button type="button" className="city-btn ghost" onClick={() => { onClose(); openPetCare(); }}><Heart /> Care for my pet</button></div>
      <div className="city-grid pets">
        {PETS.map((p) => {
          const info = PET_PERSONALITIES[p.id];
          const has = owned.has(p.id) && !lost.has(p.id);
          const using = current === p.id;
          return (
            <div key={p.id} className={"city-item" + (using ? " on" : "")}>
              <span className="city-emoji" aria-hidden="true">{info?.emoji ?? "🐾"}</span><b>{p.name}</b>
              <span className="city-small">{info?.trait}</span>
              {using ? <span className="city-tag">With you</span>
                : has ? <button type="button" className="city-btn" disabled={busy} onClick={async () => { if (await post("/api/avatar-world/customize", { action: "equip", slot: "pet", itemId: p.id }, `${p.name} is walking with you.`)) onChanged(); }}>Walk with me</button>
                  : <button type="button" className="city-btn" disabled={busy || !world} onClick={async () => { if (await post("/api/avatar-world/purchase", { itemId: p.id }, `Welcome home, ${p.name}!`)) onChanged(); }}>{lost.has(p.id) ? "Bring back" : `Adopt · ${p.price}`}</button>}
            </div>
          );
        })}
      </div>
      {msg && <p className="city-msg" role="status">{msg}</p>}
      <p className="city-small"><PawPrint className="inline h-4 w-4" /> Pets that are left unhappy for too long run away, so check in on yours.</p>
    </Sheet>
  );
}
