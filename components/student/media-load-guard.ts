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

export type MediaLoadGuardCleanup = () => void;

export function attachVideoLoadGuard(
  video: HTMLVideoElement,
  onFail: () => void,
  stallMs = MEDIA_STALL_MS,
): MediaLoadGuardCleanup {
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let sawMetadata = false;

  const clearStall = () => {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    stallTimer = undefined;
  };

  const fail = () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    onFail();
  };

  const armStall = () => {
    if (stopped || !videoLoadWarrantedStallWatch(video)) return;
    clearStall();
    stallTimer = setTimeout(() => {
      if (!sawMetadata) fail();
    }, stallMs);
  };

  const onProgress = () => {
    clearStall();
    if (!sawMetadata) armStall();
  };

  const onLoadedMetadata = () => {
    sawMetadata = true;
    clearStall();
  };

  const onError = () => fail();
  const onAbort = () => fail();
  const onEmptied = () => {
    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) fail();
  };

  if (videoAlreadyFailed(video)) {
    queueMicrotask(() => onFail());
    return () => {};
  }

  video.addEventListener("progress", onProgress);
  video.addEventListener("loadedmetadata", onLoadedMetadata);
  video.addEventListener("error", onError);
  video.addEventListener("abort", onAbort);
  video.addEventListener("emptied", onEmptied);

  const sourceNodes = [...video.querySelectorAll("source")];
  const onSourceError = () => fail();
  for (const node of sourceNodes) {
    node.addEventListener("error", onSourceError);
  }

  if (videoLoadWarrantedStallWatch(video)) armStall();

  function cleanup() {
    stopped = true;
    clearStall();
    video.removeEventListener("progress", onProgress);
    video.removeEventListener("loadedmetadata", onLoadedMetadata);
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
  onFail: () => void,
  stallMs = MEDIA_STALL_MS,
): MediaLoadGuardCleanup {
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const clearStall = () => {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    stallTimer = undefined;
  };

  const fail = () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    onFail();
  };

  const armStall = () => {
    if (stopped || (img.complete && img.naturalWidth > 0)) return;
    clearStall();
    stallTimer = setTimeout(() => {
      if (imageAlreadyFailed(img) || !img.complete) fail();
    }, stallMs);
  };

  if (imageAlreadyFailed(img)) {
    queueMicrotask(() => onFail());
    return () => {};
  }

  if (img.complete && img.naturalWidth > 0) {
    return () => {};
  }

  const onLoad = () => {
    clearStall();
    if (img.naturalWidth === 0) fail();
  };
  const onError = () => fail();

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