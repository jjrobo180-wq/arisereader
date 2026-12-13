// One of your own hubs (#/hub/<id>, shared/hubSpaces.ts): the same app as WorkHub or LifeHub, on its own saved
// things, with the bar that says which hub you're in. A mirrored one (shared/hubMirror.ts) shows "Mirrored · Live".
import { lazy, Suspense, useEffect, useState } from "react";
import { useRoute } from "wouter";
import { HubSpaceContext, MirrorPill, useHubSpaces } from "@/lib/hubSpaces";
import { markSubHub } from "@/lib/hubScope";
import type { HubSpace } from "@shared/hubSpaces";

const TeacherHub = lazy(() => import("./TeacherHub"));
const AriseTodo = lazy(() => import("./AriseTodo"));

export default function HubSpacePage() {
  const [, params] = useRoute("/hub/:id");
  const id = params?.id || "";
  const { spaces, loaded, api } = useHubSpaces();
  const known = spaces.find((s) => s.id === id) || null;
  const [fetched, setFetched] = useState<HubSpace | null | "missing">(null);
  // A hub not in the list yet (just joined on another device, or a link): ask for it.
  useEffect(() => {
    if (known || !loaded || !id) return;
    let live = true;
    api.get(id).then((s) => { if (live) setFetched(s); }, () => { if (live) setFetched("missing"); });
    return () => { live = false; };
  }, [id, loaded, !!known]); // eslint-disable-line react-hooks/exhaustive-deps
  const space = known || (fetched && fetched !== "missing" ? fetched : null);
  if (!space) return <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f7fc] px-6 text-center text-slate-700">
    {fetched === "missing" ? <><p className="text-lg font-bold text-slate-900">This hub isn't here</p><p className="max-w-sm text-sm">It was deleted, or you're not in it any more. Ask the person who made it for its code.</p><a href="#/workhub" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Back to your hubs</a></>
      : <p className="text-sm font-semibold">Opening your hub…</p>}
  </div>;
  // A sub hub keeps its own documents, notes, boards and chats (lib/hubScope.ts): said before anything in it loads.
  markSubHub(space.id, !!space.parent);
  return <HubSpaceContext.Provider value={space}>
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#f6f7fc] text-sm font-semibold text-slate-600">Opening {space.name}…</div>}>
      {space.base === "work" ? <TeacherHub key={space.id} /> : <AriseTodo key={space.id} space={`custom:${space.id}`} />}
    </Suspense>
    {space.mirror && <MirrorPill space={space} />}
  </HubSpaceContext.Provider>;
}
