// Keeps every game page you opened mounted while you browse the rest of the
// site, so pressing Back never stops a game: the room, the bots and the turn
// clock keep running, and coming back shows the table exactly as it was.
import { ComponentType, LazyExoticComponent, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Link, useLocation } from "react-router-dom";
import { StageVisible, liveGames, subscribeLive } from "./stageContext";

type Page = LazyExoticComponent<ComponentType>;

export function GameStage({ pages }: { pages: Record<string, Page> }) {
  const { pathname } = useLocation();
  const [opened, setOpened] = useState<string[]>([]);
  useEffect(() => {
    if (pages[pathname]) setOpened((o) => (o.includes(pathname) ? o : [...o, pathname]));
  }, [pathname, pages]);
  return (
    <>
      {opened.map((path) => {
        const Page = pages[path];
        const on = path === pathname;
        return (
          <StageVisible.Provider key={path} value={on}>
            <div hidden={!on} aria-hidden={!on}>
              <Suspense fallback={null}>
                <Page />
              </Suspense>
            </div>
          </StageVisible.Provider>
        );
      })}
    </>
  );
}

/** A floating "back to your game" button on every other page while a game is live. */
export function ReturnToGame({ pages }: { pages: Record<string, Page> }) {
  const { pathname } = useLocation();
  const live = useSyncExternalStore(subscribeLive, liveGames);
  const away = live.filter((g) => g.path !== pathname);
  if (!away.length || (pages[pathname] && pathname !== "/play")) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-wrap justify-center gap-2">
      {away.map((g) => (
        <Link
          key={g.path}
          to={g.path}
          className="rounded-full border border-[#f5d37a]/60 bg-[#071815]/95 px-4 py-2 text-sm font-bold text-[#f5d37a] shadow-[0_8px_30px_-8px_rgba(245,211,122,0.6)] backdrop-blur"
        >
          🐸 Back to {g.name}
        </Link>
      ))}
    </div>
  );
}
