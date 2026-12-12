import { Component, ReactNode } from "react";

/** Keeps one broken game from taking the whole run down. */
export class GameErrorBoundary extends Component<{ children: ReactNode; onCrash: () => void }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  componentDidCatch(err: unknown) {
    console.error("[gauntlet] game crashed", err);
  }
  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="py-10 text-center">
        <p className="mb-4 text-gx-muted">This puzzle tripped over a root.</p>
        <button className="gx-btn gx-btn-ghost" onClick={this.props.onCrash}>
          Skip it
        </button>
      </div>
    );
  }
}
