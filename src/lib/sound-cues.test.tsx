import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { playSoundCue, StudySoundController } from "./sound-cues";

const state = vi.hoisted(() => ({ native: false, platform: "web", available: false, yes: false, ready: false,
  nativePlay: vi.fn(async (_options: { cue: string }) => {}), nativeStop: vi.fn(async () => {}) }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => state.native, getPlatform: () => state.platform, isPluginAvailable: () => state.available },
  registerPlugin: () => ({ play: state.nativePlay, stop: state.nativeStop }),
}));
vi.mock("./settings", () => ({ useSettings: () => ({ s: { soundCues: state.yes }, ready: state.ready }) }));

it("honors setting, visibility and active media, and never falls back to web audio in native shells", () => {
  let visible = true;
  const hidden = vi.spyOn(document, "hidden", "get").mockImplementation(() => !visible);
  const play = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const pause = vi.fn();
  vi.stubGlobal("Audio", class { src = ""; play = play; pause = pause; });
  const view = render(<StudySoundController pathname="/courses" />);
  try {
    playSoundCue("quest");
    expect(play).not.toHaveBeenCalled();
    state.ready = true;
    state.yes = true;
    view.rerender(<StudySoundController pathname="/courses" />);
    expect(play).not.toHaveBeenCalled(); // Web never autoplays on mount.
    document.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(play).not.toHaveBeenCalled(); // A synthetic click cannot unlock it.
    playSoundCue("correct");
    expect(play).toHaveBeenCalledTimes(1);
    visible = false;
    document.dispatchEvent(new Event("visibilitychange"));
    playSoundCue("streak");
    expect(pause).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    visible = true;
    const media = document.createElement("audio");
    Object.defineProperty(media, "paused", { value: false });
    document.body.append(media);
    playSoundCue("quest");
    expect(play).toHaveBeenCalledTimes(1);
    media.remove();
    state.yes = false;
    view.rerender(<StudySoundController pathname="/courses" />);
    playSoundCue("quest");
    expect(play).toHaveBeenCalledTimes(1);
    state.yes = true;
    state.native = true;
    view.rerender(<StudySoundController pathname="/courses" />);
    playSoundCue("quest");
    expect(play).toHaveBeenCalledTimes(1);
    expect(state.nativePlay).not.toHaveBeenCalled();
    state.available = true;
    playSoundCue("quest");
    expect(state.nativePlay).toHaveBeenCalledWith({ cue: "quest" });
  } finally {
    view.unmount();
    hidden.mockRestore();
    vi.unstubAllGlobals();
  }
});


it("never contacts the iOS audio bridge during an isolated boot, even when installed", () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  state.native = true;
  state.platform = "ios";
  state.available = true;
  state.yes = true;
  state.ready = false;
  state.nativePlay.mockClear();
  state.nativeStop.mockClear();
  const view = render(<StudySoundController pathname="/courses" />);
  try {
    state.ready = true;
    view.rerender(<StudySoundController pathname="/courses" />);
    playSoundCue("correct");
    expect(state.nativePlay).not.toHaveBeenCalled();
    expect(state.nativeStop).not.toHaveBeenCalled();
  } finally { view.unmount(); hidden.mockRestore(); }
});
