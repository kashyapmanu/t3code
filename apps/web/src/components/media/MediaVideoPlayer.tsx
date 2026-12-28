import { RegionCommentIcon, DrawOnMediaIcon } from "../media/annotationIcons";
import { createPortal } from "react-dom";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import { PlayIcon, RotateCwIcon } from "lucide-react";
import { useGT } from "gt-react";
import { use, useRef, useState, type CSSProperties } from "react";

import { observeIntersection } from "../../lib/observeIntersection";
import { cn } from "../../lib/utils";
import { prepareVideoFirstFrame } from "../../lib/videoFirstFrame";
import { focusFullscreenVideo } from "../../lib/videoFullscreenFocus";
import { MediaStillButton, MediaUnavailableText } from "./MediaUnavailable";
import { OpenMediaLink } from "./OpenMediaLink";
import { MediaActions, type MediaActionSource } from "./MediaActions";
import { MediaAnnotationContext } from "../chat/MediaAnnotationContext";
import { MediaAnnotationDialog } from "../chat/MediaAnnotationDialog";
import { useRegionShortcut } from "../files/regionShortcut";
import { Button } from "../ui/button";

interface MediaVideoPlayerProps {
  readonly src: string | null;
  readonly actionsTarget?: HTMLElement | null;
  readonly label: string;
  readonly sourceFailed?: boolean | undefined;
  readonly unavailableDetail?: string | undefined;
  readonly originalUrl?: string | undefined;
  readonly revision?: string | null | undefined;
  readonly preload?: "visible" | "metadata" | undefined;
  readonly autoPlay?: boolean | undefined;
  readonly onOpen?: (() => void) | undefined;
  readonly className?: string | undefined;
  readonly videoClassName?: string | undefined;
  readonly stateClassName?: string | undefined;
  readonly style?: CSSProperties | undefined;
  readonly copyMarkdown?: string | undefined;
  readonly onNaturalDimensions?:
    | ((dimensions: { readonly width: number; readonly height: number }) => void)
    | undefined;
  readonly onRetry?: (() => Promise<unknown>) | undefined;
  readonly actionsSource?: MediaActionSource | undefined;
}

export function MediaVideoPlayer({
  src: latestSrc,
  label,
  sourceFailed = false,
  unavailableDetail,
  originalUrl,
  revision = null,
  preload = "visible",
  autoPlay = false,
  onOpen,
  className,
  videoClassName,
  stateClassName,
  style,
  copyMarkdown,
  onNaturalDimensions,
  onRetry,
  actionsSource,
  actionsTarget,
}: MediaVideoPlayerProps) {
  const gt = useGT();
  const annotationDestination = use(MediaAnnotationContext);
  const { shortcut } = useRegionShortcut();
  const [playbackSource, setPlaybackSource] = useState<{
    src: string;
    revision: string | null;
  } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [preloadedSrc, setPreloadedSrc] = useState<string | null>(null);
  const [annotationCapture, setAnnotationCapture] = useState<{
    readonly file: File;
    readonly timeSeconds: number;
    readonly comment: boolean;
  } | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [captureError, setCaptureError] = useState(false);
  const [corsAttempt, setCorsAttempt] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const src = playbackSource?.src ?? latestSrc;
  const sourceRevision = playbackSource === null ? revision : playbackSource.revision;
  const failed = src !== null ? failedSrc === src : sourceFailed;
  const preloaded = preloadedSrc === src || typeof IntersectionObserver === "undefined";

  const [captureSource, setCaptureSource] = useState(src);
  if (src !== captureSource) {
    setCaptureSource(src);
    setFrameReady(false);
    setCaptureError(false);
    setCorsAttempt(true);
    setAnnotationCapture(null);
  }

  // Re-signing must not reload a loaded source. Changed files load once playback pauses.
  if (
    playbackSource !== null &&
    playbackSource.revision !== revision &&
    (latestSrc !== null || sourceFailed) &&
    !playing
  ) {
    setPlaybackSource(
      revision !== null && latestSrc !== null ? { src: latestSrc, revision } : null,
    );
  }

  // Retry and failure remount the element, so its listeners live and die with it.
  const attachVideo = (video: HTMLVideoElement) => {
    videoRef.current = video;
    // A thread pop-out has its own document.
    const document = video.ownerDocument;
    const pauseWhenHidden = () => {
      // Native fullscreen and picture-in-picture show this video while its page is hidden.
      const shownOutsidePage =
        document.pictureInPictureElement === video ||
        document.fullscreenElement?.contains(video) ||
        ("webkitDisplayingFullscreen" in video && video.webkitDisplayingFullscreen === true);
      if (document.hidden && !shownOutsidePage) video.pause();
    };
    const onFullscreenChange = () => {
      pauseWhenHidden();
      focusFullscreenVideo(video);
    };
    // Chromium's "Back to tab" leaves picture-in-picture just before the tab counts as visible.
    let leaveTimer: ReturnType<typeof setTimeout> | undefined;
    const pauseIfStillHidden = () => {
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(pauseWhenHidden, 500);
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    video.addEventListener("webkitendfullscreen", pauseWhenHidden);
    video.addEventListener("leavepictureinpicture", pauseIfStillHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      video.removeEventListener("webkitendfullscreen", pauseWhenHidden);
      video.removeEventListener("leavepictureinpicture", pauseIfStillHidden);
      clearTimeout(leaveTimer);
      video.pause();
      // Pausing leaves the download open. React can reattach the ref in the same commit.
      queueMicrotask(() => {
        if (video.isConnected) return;
        video.removeAttribute("src");
        video.load();
      });
      // A detached element's pause event never reaches onPause.
      setPlaying(false);
      if (videoRef.current === video) videoRef.current = null;
    };
  };

  const annotateFrame = async (comment = true) => {
    const video = videoRef.current;
    if (
      !video ||
      !video.paused ||
      video.seeking ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      setCaptureError(true);
      return;
    }
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      setCaptureError(true);
      return;
    }
    const timeSeconds = video.currentTime;
    const canvas = video.ownerDocument.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      setCaptureError(true);
      return;
    }
    try {
      context.drawImage(video, 0, 0, width, height);
    } catch {
      // Cross-origin media without CORS headers cannot be copied to a canvas.
      setCaptureError(true);
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    ).catch(() => null);
    if (!blob) {
      setCaptureError(true);
      return;
    }
    const stem =
      (label || "video").replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "") || "video";
    const file = new File([blob], `${stem}-${timeSeconds.toFixed(3)}s.png`, {
      type: "image/png",
    });
    if (videoRef.current !== video) return;
    if (annotationDestination) setAnnotationCapture({ file, timeSeconds, comment });
    setCaptureError(false);
  };

  // On the wrapper, not the video: re-running the video's ref callback would pause playback.
  const observePreload = (player: HTMLSpanElement) => {
    if (src === null || failed || preload === "metadata" || preloaded) return;
    return observeIntersection(
      player,
      (entry) => {
        if (entry.isIntersecting) setPreloadedSrc(src);
      },
      { rootMargin: "200px" },
    );
  };

  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    const result = await settlePromise(async () => {
      await onRetry?.();
    });
    if (AsyncResult.isSuccess(result)) {
      setPlaybackSource(null);
      setFailedSrc(null);
      setLoadAttempt((current) => current + 1);
    } else {
      setFailedSrc(src);
    }
    setRetrying(false);
  };

  const annotateButton =
    annotationDestination &&
    !onOpen &&
    src !== null &&
    !failed &&
    !playing &&
    corsAttempt &&
    frameReady ? (
      <span className="flex items-center gap-1">
        {(
          [
            [true, gt`Comment on a region`, RegionCommentIcon],
            [false, gt`Annotate this frame`, DrawOnMediaIcon],
          ] as const
        ).map(([comment, label, Icon]) => (
          <SharedTooltipTrigger
            key={label}
            label={label}
            render={
              <Button
                type="button"
                size={actionsTarget ? "icon" : "icon-sm-pill"}
                variant={actionsTarget ? "media-action" : "media-close"}
                aria-label={label}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void annotateFrame(comment);
                }}
              />
            }
          >
            <Icon aria-hidden />
          </SharedTooltipTrigger>
        ))}
      </span>
    ) : null;
  const player = (
    <span
      ref={observePreload}
      className={cn("relative inline-block align-middle", className)}
      style={style}
      data-markdown-copy={copyMarkdown}
    >
      {failed && !onOpen ? (
        <span
          role="alert"
          className={cn(
            "media-still flex aspect-video max-h-full w-full flex-col items-center justify-center gap-3 rounded-lg border border-border/40 p-4",
            stateClassName,
          )}
        >
          <MediaUnavailableText kind="video" name={label} detail={unavailableDetail} />
          <span className="flex flex-wrap items-center justify-center gap-1.5">
            {latestSrc !== null || onRetry ? (
              <MediaStillButton disabled={retrying} onClick={() => void retry()}>
                <RotateCwIcon className={cn(retrying && "motion-safe:animate-spin")} />
                {retrying ? gt`Retrying…` : gt`Retry video`}
              </MediaStillButton>
            ) : null}
            <OpenMediaLink
              originalUrl={originalUrl}
              src={latestSrc ?? src}
              fileName={label}
              tone="still"
            />
          </span>
        </span>
      ) : src !== null && !failed ? (
        <video
          key={loadAttempt}
          ref={attachVideo}
          src={src}
          aria-label={label || gt`Video preview`}
          aria-hidden={onOpen ? true : undefined}
          autoPlay={onOpen ? false : autoPlay}
          controls={!onOpen}
          crossOrigin={annotationDestination && corsAttempt ? "anonymous" : undefined}
          muted={onOpen ? true : undefined}
          playsInline
          preload={preload === "metadata" || preloaded ? "metadata" : "none"}
          className={cn(
            "aspect-video max-h-full w-full bg-black object-contain",
            onOpen && "pointer-events-none",
            videoClassName,
          )}
          style={style}
          onLoadedMetadata={(event) => {
            const video = event.currentTarget;
            prepareVideoFirstFrame(video);
            if (video.videoWidth > 0 && video.videoHeight > 0) {
              onNaturalDimensions?.({ width: video.videoWidth, height: video.videoHeight });
            }
            setFrameReady(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
            if (sourceRevision !== null) setPlaybackSource({ src, revision: sourceRevision });
          }}
          onLoadedData={() => setFrameReady(true)}
          onKeyDown={(event) => {
            if (!annotationDestination || playing || !corsAttempt || !frameReady) return;
            if (!matchesKeybindingShortcut(event.nativeEvent, shortcut, navigator.platform)) return;
            event.preventDefault();
            event.stopPropagation();
            void annotateFrame();
          }}
          onPlay={() => {
            setPlaying(true);
            setPlaybackSource({ src, revision: sourceRevision });
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => {
            if (annotationDestination && corsAttempt) {
              setFrameReady(false);
              setCorsAttempt(false);
              setLoadAttempt((current) => current + 1);
              return;
            }
            setPlaying(false);
            setFrameReady(false);
            setPlaybackSource(null);
            if (latestSrc === null || src === latestSrc) setFailedSrc(src);
          }}
        />
      ) : (
        <span
          role="status"
          aria-label={failed ? gt`Video preview unavailable` : gt`Loading video`}
          className={cn(
            "block aspect-video w-full rounded-lg bg-muted/60",
            failed && "media-still",
            stateClassName,
          )}
          style={style}
        />
      )}
      {onOpen ? (
        <button
          type="button"
          aria-label={label ? gt`Play ${{ name: label }}` : gt`Play video`}
          onClick={onOpen}
          className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-black/50 text-white">
            <PlayIcon aria-hidden className="size-4 fill-current" />
          </span>
        </button>
      ) : null}
      {actionsTarget === undefined && annotateButton ? (
        <span className="absolute right-2 top-2 z-10">{annotateButton}</span>
      ) : null}
      {captureError ? (
        <span
          role="alert"
          className="absolute right-2 top-11 z-10 rounded-md bg-black/75 px-2 py-1 text-2xs text-white"
        >
          {gt`Unable to capture this frame. Try pausing the video again.`}
        </span>
      ) : null}
    </span>
  );
  const content = actionsSource ? (
    <MediaActions source={actionsSource}>{player}</MediaActions>
  ) : (
    player
  );
  return (
    <>
      {content}
      {actionsTarget && annotateButton ? createPortal(annotateButton, actionsTarget) : null}
      {annotationCapture && annotationDestination ? (
        <MediaAnnotationDialog
          threadRef={annotationDestination.target}
          environmentId={annotationDestination.environmentId}
          onSend={annotationDestination.onSend}
          file={annotationCapture.file}
          sourceName={label}
          timeSeconds={annotationCapture.timeSeconds}
          onClose={() => setAnnotationCapture(null)}
          startInComment={annotationCapture.comment}
        />
      ) : null}
    </>
  );
}
