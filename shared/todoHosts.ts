// The addresses of the Todo Super App website. arisetodo.com is the first; todosuperapp.com (Dec 20, 2026, the
// owner: "two urls for 1 site") is the same site. Every check of "is this the To Do site?" goes through here.
export const TODO_HOSTS = ["arisetodo.com", "www.arisetodo.com", "todosuperapp.com", "www.todosuperapp.com"] as const;

/** True for any of the Todo Super App website's addresses (a host name, without the port). */
export function isTodoHostName(host: string | null | undefined): boolean {
  return (TODO_HOSTS as readonly string[]).includes(String(host || "").split(":")[0].toLowerCase());
}

/** The same test as a pattern, for code that matches a host name with a regular expression. */
export const TODO_HOST_RE = /^(www\.)?(arisetodo|todosuperapp)\.com$/i;

/** todosuperapp.com and its www: the server sends them on to arisetodo.com (server/index.ts). */
export function isTodoRedirectHost(host: string | null | undefined): boolean {
  const h = String(host || "").split(":")[0].toLowerCase();
  return h === "todosuperapp.com" || h === "www.todosuperapp.com";
}
