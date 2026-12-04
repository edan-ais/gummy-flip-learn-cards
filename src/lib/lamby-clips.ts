// Professor Lamby's clips live at /lamby/<name>.mp4 and are served without cache
// headers, so every screen that mounted a fresh <video> waited on the network and
// sat on the static poster first. Warm each clip into a blob URL once and hand that
// to the video element instead: the data is already in memory, so the animation
// starts the moment the screen appears.
const clips = new Map<string, string>();
const pending = new Map<string, Promise<void>>();

export const LAMBY_CLIPS = ["wave", "idle", "think", "cheer", "read", "celebrating", "thumbsup"] as const;

export function warmLambyClip(name: string, onReady?: () => void): Promise<void> {
  let p = pending.get(name);
  if (!p) {
    p = fetch(`/lamby/${name}.mp4`)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (b) clips.set(name, URL.createObjectURL(b));
        onReady?.();
      })
      .catch(() => {
        pending.delete(name);
      });
    pending.set(name, p);
  }
  return p;
}

export function warmAllLambyClips(onReady?: () => void): void {
  for (const n of LAMBY_CLIPS) void warmLambyClip(n, onReady);
}

// The blob URL once the clip is warm, otherwise the plain path so the video can
// start buffering on its own. Callers pick this once per mounted video so an
// already-playing clip is never restarted by a src swap.
export function lambyClipUrl(name: string): string {
  return clips.get(name) ?? `/lamby/${name}.mp4`;
}
