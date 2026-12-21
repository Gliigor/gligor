import { Navigate, Route, Routes } from "react-router-dom";
import GauntletHome from "./pages/Home";
import RacePage from "./pages/Race";
import Practice from "./pages/Practice";
import DuelPage from "./pages/Duel";
import { BASE_PATH } from "./brand";

/** Everything under /#/pepetle, loaded as one lazy chunk (each game is its own chunk on top). */
export default function GauntletRoutes() {
  return (
    <Routes>
      <Route index element={<GauntletHome />} />
      <Route path="race/:code" element={<RacePage />} />
      <Route path="duel/:id?" element={<DuelPage />} />
      <Route path="play/:id" element={<Practice />} />
      <Route path="*" element={<Navigate to={BASE_PATH} replace />} />
    </Routes>
  );
}
