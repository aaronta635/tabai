/** Client-side stall window for tutorial/score loads (no extra prefetch). */
export const MEDIA_STALL_MS = 8_000;

export function videoAlreadyFailed(video: HTMLVideoElement): boolean {
  if (video.error) return true;
  return video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE;
}

export function imageAlreadyFailed(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth === 0;
}

/** True when a stall timer is appropriate (respect preload="none" with no active load). */
export function videoLoadWarrantedStallWatch(video: HTMLVideoElement): boolean {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) return false;
  const hasSrc = Boolean(video.currentSrc || video.getAttribute("src"));
  if (!hasSrc) return false;
  if (video.preload === "none") {
    return video.networkState === HTMLMediaElement.NETWORK_LOADING;
  }
  return video.networkState !== HTMLMediaElement.NETWORK_EMPTY;
}

export type MediaLoadGuardHandlers = {
  onHardFail: () => void;
  onSlowLoad?: () => void;
  onSlowClear?: () => void;
};

export type MediaLoadGuardOptions = {
  /** Abort/emptied and transient errors from our own Try-again reload. */
  shouldIgnoreRetryNoise?: () => boolean;
  /** Ends the self-reload window when a new fetch begins. */
  onLoadStarted?: () => void;
};

export type MediaLoadGuardCleanup = () => void;

function videoReachedMetadata(video: HTMLVideoElement) {
  return video.readyState >= HTMLMediaElement.HAVE_METADATA;
}

export function attachVideoLoadGuard(
  video: HTMLVideoElement,
  handlers: MediaLoadGuardHandlers,
  stallMs = MEDIA_STALL_MS,
  options?: MediaLoadGuardOptions,
): MediaLoadGuardCleanup {
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let sawMetadata = false;
  let lastBufferedEnd = 0;

  const clearStall = () => {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    stallTimer = undefined;
  };

  const hardFail = () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    handlers.onHardFail();
  };

  const markLoaded = () => {
    sawMetadata = true;
    clearStall();
    handlers.onSlowClear?.();
  };

  const noteBufferProgress = () => {
    if (videoReachedMetadata(video)) {
      markLoaded();
      return;
    }
    const end = video.buffered.length > 0 ? video.buffered.end(video.buffered.length - 1) : 0;
    if (end > lastBufferedEnd) {
      lastBufferedEnd = end;
      handlers.onSlowClear?.();
      clearStall();
      if (!sawMetadata && videoLoadWarrantedStallWatch(video)) armStall();
    }
  };

  const armStall = () => {
    if (stopped || sawMetadata || !videoLoadWarrantedStallWatch(video)) return;
    clearStall();
    stallTimer = setTimeout(() => {
      if (!sawMetadata) handlers.onSlowLoad?.();
    }, stallMs);
  };

  const onProgress = () => {
    noteBufferProgress();
    if (!sawMetadata) armStall();
  };

  const onLoadedMetadata = () => markLoaded();
  const onLoadedData = () => {
    if (videoReachedMetadata(video)) markLoaded();
  };
  const onCanPlay = () => {
    if (videoReachedMetadata(video)) markLoaded();
  };
  const onReadyStateChange = () => {
    noteBufferProgress();
    if (videoReachedMetadata(video)) markLoaded();
  };

  const ignoringNoise = () => options?.shouldIgnoreRetryNoise?.() ?? false;

  const onError = () => {
    if (ignoringNoise()) return;
    hardFail();
  };
  const onAbort = () => {
    if (ignoringNoise()) return;
    hardFail();
  };
  const onEmptied = () => {
    if (ignoringNoise()) return;
    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) hardFail();
  };
  const onLoadStart = () => {
    options?.onLoadStarted?.();
    sawMetadata = false;
    handlers.onSlowClear?.();
    if (videoLoadWarrantedStallWatch(video)) armStall();
  };

  if (videoAlreadyFailed(video) && !ignoringNoise()) {
    queueMicrotask(() => handlers.onHardFail());
    return () => {};
  }

  if (videoReachedMetadata(video)) {
    queueMicrotask(() => handlers.onSlowClear?.());
    return () => {};
  }

  video.addEventListener("loadstart", onLoadStart);
  video.addEventListener("progress", onProgress);
  video.addEventListener("loadedmetadata", onLoadedMetadata);
  video.addEventListener("loadeddata", onLoadedData);
  video.addEventListener("canplay", onCanPlay);
  video.addEventListener("readystatechange", onReadyStateChange);
  video.addEventListener("error", onError);
  video.addEventListener("abort", onAbort);
  video.addEventListener("emptied", onEmptied);

  const sourceNodes = [...video.querySelectorAll("source")];
  const onSourceError = () => hardFail();
  for (const node of sourceNodes) {
    node.addEventListener("error", onSourceError);
  }

  if (videoLoadWarrantedStallWatch(video)) armStall();

  function cleanup() {
    stopped = true;
    clearStall();
    video.removeEventListener("loadstart", onLoadStart);
    video.removeEventListener("progress", onProgress);
    video.removeEventListener("loadedmetadata", onLoadedMetadata);
    video.removeEventListener("loadeddata", onLoadedData);
    video.removeEventListener("canplay", onCanPlay);
    video.removeEventListener("readystatechange", onReadyStateChange);
    video.removeEventListener("error", onError);
    video.removeEventListener("abort", onAbort);
    video.removeEventListener("emptied", onEmptied);
    for (const node of sourceNodes) {
      node.removeEventListener("error", onSourceError);
    }
  }

  return cleanup;
}

export function attachImageLoadGuard(
  img: HTMLImageElement,
  handlers: MediaLoadGuardHandlers,
  stallMs = MEDIA_STALL_MS,
  options?: MediaLoadGuardOptions,
): MediaLoadGuardCleanup {
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let loaded = false;

  const clearStall = () => {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    stallTimer = undefined;
  };

  const hardFail = () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    handlers.onHardFail();
  };

  const markLoaded = () => {
    loaded = true;
    clearStall();
    handlers.onSlowClear?.();
  };

  const armStall = () => {
    if (stopped || loaded || (img.complete && img.naturalWidth > 0)) return;
    clearStall();
    stallTimer = setTimeout(() => {
      if (!loaded && !img.complete) handlers.onSlowLoad?.();
    }, stallMs);
  };

  const ignoringNoise = () => options?.shouldIgnoreRetryNoise?.() ?? false;

  if (imageAlreadyFailed(img) && !ignoringNoise()) {
    queueMicrotask(() => handlers.onHardFail());
    return () => {};
  }

  if (img.complete && img.naturalWidth > 0) {
    return () => {};
  }

  const onLoad = () => {
    options?.onLoadStarted?.();
    if (img.naturalWidth === 0) {
      hardFail();
      return;
    }
    markLoaded();
  };
  const onError = () => {
    if (ignoringNoise()) return;
    hardFail();
  };

  img.addEventListener("load", onLoad);
  img.addEventListener("error", onError);
  armStall();

  function cleanup() {
    stopped = true;
    clearStall();
    img.removeEventListener("load", onLoad);
    img.removeEventListener("error", onError);
  }

  return cleanup;
}