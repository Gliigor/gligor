import { Link } from "react-router-dom";
import ForestBackdrop from "@/forest/ForestBackdrop";
import "@/styles/forest-theme.css";

export default function NotFound() {
  return (
    <main className="gx relative isolate grid min-h-screen place-items-center bg-gx-bg px-6 text-center">
      <ForestBackdrop variant="full" />
      <div className="relative pb-16">
        <p className="gx-eyebrow">gligor.xyz · 404</p>
        <h1 className="mt-4 text-4xl sm:text-5xl">Page not found</h1>
        <nav aria-label="Return to the site" className="mt-8 flex flex-wrap justify-center gap-3">
          <Link className="gx-btn gx-btn-primary" to="/">Back home</Link>
          <Link className="gx-btn gx-btn-ghost" to="/play">Game lobby</Link>
        </nav>
      </div>
    </main>
  );
}
