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
  it("fails on mount when the element already errored", async () => {
    const video = document.createElement("video");
    Object.defineProperty(video, "error", { configurable: true, value: { code: 4 } });
    const onFail = vi.fn();
    attachVideoLoadGuard(video, onFail, 100);
    await vi.waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
  });

  it("fails on source child error", () => {
    const video = document.createElement("video");
    const source = document.createElement("source");
    source.src = "https://cdn.example/tutorial.mp4";
    video.append(source);
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const onFail = vi.fn();
    attachVideoLoadGuard(video, onFail, 100);
    fireEvent.error(source);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it("fires stall when no progress before metadata", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    expect(videoLoadWarrantedStallWatch(video)).toBe(true);
    const onFail = vi.fn();
    attachVideoLoadGuard(video, onFail, 100);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    vi.runAllTimers();
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it("resets the stall timer on progress", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    Object.defineProperty(video, "currentSrc", { configurable: true, get: () => "https://cdn.example/tutorial.mp4" });
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const onFail = vi.fn();
    attachVideoLoadGuard(video, onFail, 100);
    vi.advanceTimersByTime(60);
    video.dispatchEvent(new Event("progress"));
    vi.advanceTimersByTime(60);
    expect(onFail).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it("does not arm stall when preload is none and nothing is loading", () => {
    const video = document.createElement("video");
    video.preload = "none";
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_EMPTY,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    expect(videoLoadWarrantedStallWatch(video)).toBe(false);
    const onFail = vi.fn();
    attachVideoLoadGuard(video, onFail, 100);
    vi.advanceTimersByTime(MEDIA_STALL_MS + 100);
    expect(onFail).not.toHaveBeenCalled();
  });

  it("cleans up timers on unmount", () => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.src = "https://cdn.example/tutorial.mp4";
    patchVideoState(video, {
      networkState: HTMLMediaElement.NETWORK_LOADING,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    const onFail = vi.fn();
    const cleanup = attachVideoLoadGuard(video, onFail, 100);
    cleanup();
    vi.advanceTimersByTime(200);
    expect(onFail).not.toHaveBeenCalled();
  });
});

describe("attachImageLoadGuard", () => {
  it("detects failed decode on mount when complete with zero width", async () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "complete", { configurable: true, get: () => true });
    Object.defineProperty(img, "naturalWidth", { configurable: true, get: () => 0 });
    expect(imageAlreadyFailed(img)).toBe(true);
    const onFail = vi.fn();
    attachImageLoadGuard(img, onFail, 100);
    await vi.waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
  });

  it("stalls when neither load nor error arrives", () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "complete", { configurable: true, get: () => false });
    const onFail = vi.fn();
    attachImageLoadGuard(img, onFail, 100);
    vi.advanceTimersByTime(100);
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});