import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

const player = vi.hoisted(() => ({ close: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: "/exam/sample/memorize" }),
  useParams: () => ({ examId: "sample" }),
}));
vi.mock("@/lib/player", () => ({
  usePlayer: () => ({ started: true, current: { title: "Sample" }, close: player.close, time: 1, duration: 2 }),
}));
vi.mock("@/lib/profile", () => ({ useMyProfile: vi.fn() }));
vi.mock("@/lib/gems-client", () => ({ useGems: vi.fn() }));
vi.mock("@/lib/streak", () => ({ useStreak: vi.fn() }));
vi.mock("@/components/study/SyllabusUpload", () => ({ SyllabusUpload: () => null }));

import { MiniPlayer } from "@/components/study/Shell";

function Fixture({ withTab }: { withTab: boolean }) {
  const [open, setOpen] = useState(true);
  player.close.mockImplementation(() => setOpen(false));
  return <div className="app-frame">
    <main>Recall exercise</main>
    {withTab && <nav className="study-tabbar">
      <a className="tab" data-active="true" href="/exam/sample/memorize">Memorize</a>
      <a className="tab" href="/exam/sample/practice">Practice</a>
    </nav>}
    {open && <MiniPlayer />}
  </div>;
}

describe("Mini-player focus on close", () => {
  it("focuses the active study link when the close button is removed", () => {
    render(<Fixture withTab />);
    const close = screen.getByRole("button", { name: "Close podcast player" });
    close.focus();
    fireEvent.click(close);
    expect(close).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Memorize" })).toHaveFocus();
  });

  it("focuses main without adding a tab stop when no active link is available", () => {
    render(<Fixture withTab={false} />);
    const close = screen.getByRole("button", { name: "Close podcast player" });
    close.focus();
    fireEvent.click(close);
    expect(close).not.toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveFocus();
    expect(main).toHaveAttribute("tabindex", "-1");
  });
});
