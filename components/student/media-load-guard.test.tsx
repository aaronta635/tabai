/** @vitest-environment happy-dom */

import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MEDIA_STALL_MS,
  attachImageLoadGuard,
  attachVideoLoadGuard,
  imageAlreadyFailed,
  videoAlreadyFailed,
  videoLoadWarrantedStallWatch,
} from "@/components/student/media-load-guard";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function patchVideoState(
  video: HTMLVideoElement,
  state: { networkState?: number; readyState?: number },
) {
  if (state.networkState !== undefined) {
    vi.spyOn(video, "networkState", "get").mockReturnValue(state.networkState);
  }
  if (state.readyState !== undefined) {
    vi.spyOn(video, "readyState", "get").mockReturnValue(state.readyState);
  }
}

function guardHandlers() {
  return {
    onHardFail: vi.fn(),
    onSlowLoad: vi.fn(),
    onSlowClear: vi.fn(),
  };
}

describe("videoAlreadyFailed", () => {
  it("detects an existing media error before handlers attach", () => {
    const video = document.createElement("video");
    Object.defineProperty(video, "error", { configurable: true, value: { code: 4 } });
    expect(videoAlreadyFailed(video)).toBe(true);
  });

  it("detects network no source before handlers attach", () => {
    const stub = { error: null, networkState: HTMLMediaElement.NETWORK_NO_SOURCE } as HTMLVideoElement;
    expect(videoAlreadyFailed(stub)).toBe(true);
  });
});

describe("attachVideoLoadGuard", () => {
  it("hard-fails on mount when the element already errored", async () => {
    const video = document.createElement("video");
    Object.defineProperty(video, "error", { configurable: true, value: { code: 4 } });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    await vi.waitFor(() => expect(handlers.onHardFail).toHaveBeenCalledTimes(1));
    expect(handlers.onSlowLoad).not.toHaveBeenCalled();
  });

  it("hard-fails on source child error", () => {
    const video = document.createElement("video");
    const source = document.createElement("source");
    source.src = "https://cdn.example/tutorial.mp4";
    video.append(source);
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    fireEvent.error(source);
    expect(handlers.onHardFail).toHaveBeenCalledTimes(1);
  });

  it("shows a slow-load hint without hard-failing when metadata is still missing", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    expect(videoLoadWarrantedStallWatch(video)).toBe(true);
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    vi.runAllTimers();
    expect(handlers.onSlowLoad).toHaveBeenCalledTimes(1);
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("clears the slow hint when metadata arrives", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    vi.runAllTimers();
    handlers.onSlowLoad.mockClear();
    vi.spyOn(video, "readyState", "get").mockReturnValue(HTMLMediaElement.HAVE_METADATA);
    video.dispatchEvent(new Event("loadedmetadata"));
    expect(handlers.onSlowClear).toHaveBeenCalled();
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("hard-fails after a slow hint if the video errors later", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    vi.runAllTimers();
    expect(handlers.onSlowLoad).toHaveBeenCalled();
    fireEvent.error(video);
    expect(handlers.onHardFail).toHaveBeenCalledTimes(1);
  });

  it("resets the stall timer on progress without hard-failing", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    vi.advanceTimersByTime(60);
    video.dispatchEvent(new Event("progress"));
    vi.advanceTimersByTime(60);
    expect(handlers.onSlowLoad).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(handlers.onSlowLoad).toHaveBeenCalledTimes(1);
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("does not arm stall when preload is none and nothing is loading", () => {
    const video = document.createElement("video");
    video.preload = "none";
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_EMPTY,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    expect(videoLoadWarrantedStallWatch(video)).toBe(false);
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    vi.advanceTimersByTime(MEDIA_STALL_MS + 100);
    expect(handlers.onSlowLoad).not.toHaveBeenCalled();
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("ignores abort and emptied during a self reload", () => {
    const selfReload = { current: true };
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100, {
      shouldIgnoreRetryNoise: () => selfReload.current,
      onLoadStarted: () => {
        selfReload.current = false;
      },
    });
    video.dispatchEvent(new Event("abort"));
    video.dispatchEvent(new Event("emptied"));
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("hard-fails on abort when the abort is not from our reload", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100);
    video.dispatchEvent(new Event("abort"));
    expect(handlers.onHardFail).toHaveBeenCalledTimes(1);
  });

  it("hard-fails after self reload settles and the new load errors", () => {
    const selfReload = { current: true };
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100, {
      shouldIgnoreRetryNoise: () => selfReload.current,
      onLoadStarted: () => {
        selfReload.current = false;
      },
    });
    video.dispatchEvent(new Event("loadstart"));
    expect(selfReload.current).toBe(false);
    fireEvent.error(video);
    expect(handlers.onHardFail).toHaveBeenCalledTimes(1);
  });

  it("re-arms the stall hint after self reload begins", () => {
    const selfReload = { current: true };
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    attachVideoLoadGuard(video, handlers, 100, {
      shouldIgnoreRetryNoise: () => selfReload.current,
      onLoadStarted: () => {
        selfReload.current = false;
      },
    });
    vi.runAllTimers();
    expect(handlers.onSlowLoad).toHaveBeenCalledTimes(1);
    handlers.onSlowLoad.mockClear();
    video.dispatchEvent(new Event("loadstart"));
    vi.advanceTimersByTime(100);
    expect(handlers.onSlowLoad).toHaveBeenCalledTimes(1);
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });

  it("cleans up timers on unmount", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.src = "https://cdn.example/tutorial.mp4";
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const handlers = guardHandlers();
    const cleanup = attachVideoLoadGuard(video, handlers, 100);
    cleanup();
    vi.advanceTimersByTime(200);
    expect(handlers.onSlowLoad).not.toHaveBeenCalled();
  });
});

describe("attachImageLoadGuard", () => {
  it("hard-fails on mount when complete with zero width", async () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "complete", { configurable: true, get: () => true });
    Object.defineProperty(img, "naturalWidth", { configurable: true, get: () => 0 });
    expect(imageAlreadyFailed(img)).toBe(true);
    const handlers = guardHandlers();
    attachImageLoadGuard(img, handlers, 100);
    await vi.waitFor(() => expect(handlers.onHardFail).toHaveBeenCalledTimes(1));
  });

  it("slow-load hint when neither load nor error arrives, without replacing the image", () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "complete", { configurable: true, get: () => false });
    const handlers = guardHandlers();
    attachImageLoadGuard(img, handlers, 100);
    vi.advanceTimersByTime(100);
    expect(handlers.onSlowLoad).toHaveBeenCalledTimes(1);
    expect(handlers.onHardFail).not.toHaveBeenCalled();
  });
});