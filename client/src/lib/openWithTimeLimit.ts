// A request the phone never hears back from (a weak signal, the server restarting) used to leave WorkHub's
// "Opening your Arise WorkHub…" up for good (Dec 4, 2026). Each try gives up after `ms` and is tried again
// (`tries` in all) while `live()`, then fails so the page can say so, with Try again.
export async function openWithTimeLimit(url: string, init: RequestInit, live: () => boolean, ms = 12_000, tries = 3,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Promise<Response> {
  for (let n = 1; ; n++) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try { return await fetcher(url, { ...init, signal: stop.signal }); }
    catch (err) {
      if (n >= tries || !live()) throw stop.signal.aborted ? new Error("Arise WorkHub didn't answer. Check your connection and try again.") : err;
    } finally { clearTimeout(timer); }
  }
}
