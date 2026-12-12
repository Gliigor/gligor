import { useEffect } from "react";
import { Github, Mail } from "lucide-react";
import Scene from "@/forest/Scene";
import ForestBackdrop from "@/forest/ForestBackdrop";
import { SECTIONS, SECTION_VIEWS, XIcon } from "@/forest/sections";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import "@/styles/forest-theme.css";
import "@/forest/forest.css";

/** Reduced motion: the same sections as a normal scrolling page over a still forest. */
function StillForest() {
  return (
    <div className="gx fx-static">
      <ForestBackdrop variant="full" />
      <header className="fx-header">
        <a href="#/" className="fx-logo">
          gligor<span className="text-gx-accent">.</span>xyz
        </a>
        <nav className="fx-nav" aria-label="Sections">
          {SECTIONS.slice(1).map((s) => (
            <button
              key={s.id}
              type="button"
              className="fx-nav-link"
              onClick={() => document.getElementById(`forest-${s.id}`)?.scrollIntoView()}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <div className="fx-social">
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
            <Github size={18} aria-hidden />
          </a>
          <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="X">
            <XIcon size={16} />
          </a>
          <a href="mailto:gligor@jancev.com" aria-label="Email">
            <Mail size={18} aria-hidden />
          </a>
        </div>
      </header>
      <main>
        {SECTIONS.map((s) => {
          const View = SECTION_VIEWS[s.id];
          return (
            <section key={s.id} id={`forest-${s.id}`} aria-label={s.label} className="fx-static-section">
              <View onExplore={() => document.getElementById("forest-gauntlet")?.scrollIntoView()} />
            </section>
          );
        })}
      </main>
    </div>
  );
}

const Index = () => {
  const still = useReducedMotion();
  useEffect(() => {
    document.title = "Gligor Jancev · tools, games and the Gauntlet";
  }, []);
  return still ? <StillForest /> : <Scene />;
};

export default Index;
