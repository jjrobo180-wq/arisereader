// The open hub's to-do list, for plugins that add to it or attach to it from outside the hub's own code
// (the Google plugin: a Doc on a to-do, an email made into a to-do). WorkHub, LifeHub and FamilyHub each
// provide it (Nov 25, 2026).
import { createContext, useContext } from "react";
import type { GoogleFile } from "@shared/googleConnect";

export type HubTasksBridge = {
  hub: "work" | "life" | "family";
  tasks: { id: string; title: string; done: boolean; dueDate: string; dueTime?: string; notes?: string; /** When it was checked off (an ISO time, or a day). */ completedAt?: string }[];
  /** Adds a to-do (due on a day, if given); returns its id. */
  add: (title: string, notes: string, due?: string) => string;
  /** Checks a to-do off, or back on (page blocks in Plugin Maker, Dec 22, 2026). */
  toggle?: (id: string) => void;
  /** The hub's calendar from one day to another (YYYY-MM-DD), repeats worked out, in order. */
  eventsBetween?: (from: string, to: string) => { id: string; title: string; date: string; time?: string; color?: string }[];
  /** Puts a Google file's link on a to-do. */
  attach: (taskId: string, file: GoogleFile) => void;
  /** Brings Classroom assignments in (WorkHub only); says what happened. */
  syncClassroom?: () => Promise<string>;
};
export const HubTasksContext = createContext<HubTasksBridge | null>(null);
export const useHubTasks = () => useContext(HubTasksContext);
