// Is eye gaze mode on for whoever is reading (lib/eyeGazeMode.ts)? Pages use it to show one quiz question, or one
// page of a story, at a time.
import { useAuth } from "@/context/AuthContext";
import { useEyeGaze } from "@/lib/eyeGazeMode";

export function useGazeMode(): boolean {
  const { user } = useAuth();
  const [gaze] = useEyeGaze(user?.id, !!user?.is_eye_gaze_user);
  return !!user && gaze.on;
}
