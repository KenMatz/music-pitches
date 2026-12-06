// Keep the screen on during performance mode (DESIGN.md §5.7).

export type WakeStatus = "on" | "unsupported" | "failed";

/**
 * Hold a screen wake lock until the returned function is called. Browsers
 * drop the lock when the page is hidden, so it's re-acquired whenever the
 * page becomes visible again.
 */
export function keepScreenOn(onStatus: (s: WakeStatus) => void): () => void {
  const wl = typeof navigator !== "undefined" ? navigator.wakeLock : undefined;
  if (!wl) {
    onStatus("unsupported");
    return () => {};
  }
  let sentinel: WakeLockSentinel | null = null;
  let stopped = false;

  const acquire = async () => {
    if (stopped || document.visibilityState !== "visible") return;
    try {
      sentinel = await wl.request("screen");
      if (stopped) {
        void sentinel.release();
        return;
      }
      onStatus("on");
    } catch {
      onStatus("failed");
    }
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") void acquire();
  };

  void acquire();
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    void sentinel?.release().catch(() => {});
    sentinel = null;
  };
}
