import type { Plugin } from "vite";

/** Arise Reader's start screen (client/index.html, between reader-boot:start and reader-boot:end) is for the Reader
 * iPhone app only: every other build (the website, the To Do app) leaves it out of the page. */
export function readerBootOnlyInReader(nativeApp = process.env.VITE_NATIVE_APP || ""): Plugin {
  return {
    name: "reader-boot-only-in-reader",
    transformIndexHtml(html) {
      return nativeApp === "reader" ? html : html.replace(/[ \t]*<!-- reader-boot:start -->[\s\S]*?<!-- reader-boot:end -->\n?/, "");
    },
  };
}
