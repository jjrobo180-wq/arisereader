// Arise Reader's Haven City for students (route /city). The city itself is game/city/CityPage.tsx, which the hubs'
// Haven City plugin opens too (mode "hub").
import CityPage from "@/game/city/CityPage";

export default function AriseCity() {
  return <CityPage mode="reader" />;
}
