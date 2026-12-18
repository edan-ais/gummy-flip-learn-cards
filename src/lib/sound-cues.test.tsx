import { act, render } from "@testing-library/react";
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
    state.platform = "android";
    view.rerender(<StudySoundController pathname="/" />);
    playSoundCue("quest");
    expect(play).toHaveBeenCalledTimes(1);
    expect(state.nativePlay).not.toHaveBeenCalled();
    state.available = true;
    playSoundCue("quest");
    expect(state.nativePlay).toHaveBeenCalledWith({ cue: "quest" });
    state.yes = false;
    view.rerender(<StudySoundController pathname="/" />);
  } finally {
    view.unmount();
    hidden.mockRestore();
    vi.unstubAllGlobals();
  }
});


it("plays one iOS opener after a visible paint and never calls the old Capacitor bridge", () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.useFakeTimers();
  state.native = true;
  state.platform = "ios";
  state.available = true;
  state.yes = true;
  state.ready = false;
  state.nativePlay.mockClear();
  state.nativeStop.mockClear();
  const postMessage = vi.fn();
  vi.stubGlobal("webkit", { messageHandlers: { studyLambSoundAfterPaint: { postMessage } } });
  document.documentElement.classList.add("sl-auth-check");
  const view = render(<><main>Study ready</main><StudySoundController pathname="/" /></>);
  try {
    vi.spyOn(view.getByText("Study ready"), "getClientRects").mockReturnValue([{ width: 390 }] as unknown as DOMRectList);
    state.ready = true;
    view.rerender(<><main>Study ready</main><StudySoundController pathname="/" /></>);
    act(() => vi.advanceTimersByTime(150));
    playSoundCue("quest");
    expect(postMessage).not.toHaveBeenCalled();
    document.documentElement.classList.remove("sl-auth-check");
    act(() => vi.advanceTimersByTime(200));
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ action: "play", cue: "opener" });
    playSoundCue("quest");
    expect(postMessage).toHaveBeenLastCalledWith({ action: "play", cue: "quest" });
    view.rerender(<><main>Study ready</main><StudySoundController pathname="/courses" /></>);
    act(() => vi.advanceTimersByTime(200));
    expect(postMessage.mock.calls.filter(([message]) => message.cue === "opener")).toHaveLength(1);
    state.yes = false;
    view.rerender(<><main>Study ready</main><StudySoundController pathname="/courses" /></>);
    expect(postMessage).toHaveBeenLastCalledWith({ action: "stop" });
    expect(state.nativePlay).not.toHaveBeenCalled();
    expect(state.nativeStop).not.toHaveBeenCalled();
  } finally {
    view.unmount(); hidden.mockRestore(); vi.unstubAllGlobals(); vi.useRealTimers();
    document.documentElement.classList.remove("sl-auth-check");
  }
});
