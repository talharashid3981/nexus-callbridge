"use client";

import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import type { CallRecordingStatus } from "@/models/CallRecording";

interface CallRecording {
  id: string;
  status: CallRecordingStatus;
  durationSeconds: number | null;
}

export default function CallRecordingPlayer({
  callId,
  recording,
  callDurationSeconds,
}: {
  callId: string;
  recording?: CallRecording;
  callDurationSeconds?: number;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [metadataDuration, setMetadataDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState("");
  const available = recording?.status === "completed";
  const duration =
    metadataDuration > 0
      ? metadataDuration
      : (recording?.durationSeconds ??
        (available ? callDurationSeconds ?? 0 : 0));
  const progress =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const recordingLabel = available
    ? "Call recording"
    : recording?.status === "in-progress"
      ? "Recording in progress"
      : recording?.status === "deleted"
        ? "Recording unavailable"
        : "No recording was created";

  function formatTime(value: number) {
    const totalSeconds = Number.isFinite(value)
      ? Math.max(0, Math.floor(value))
      : 0;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !available) return;
    setPlaybackError("");
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaybackError("Unable to play this recording.");
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  function seekTo(value: string) {
    const nextTime = Number(value);
    if (!Number.isFinite(nextTime) || !audioRef.current) return;
    audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  return (
    <div className="mt-3 max-w-md">
      <p className="mb-1.5 text-[13px] font-medium text-text-2">
        {recordingLabel}
      </p>
      <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-soft/60 px-3 py-2">
        <button
          aria-label={
            available
              ? playing
                ? "Pause call recording"
                : "Play call recording"
              : recordingLabel
          }
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-900 text-surface transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:bg-border-input disabled:text-muted"
          disabled={!available}
          onClick={() => void togglePlayback()}
          type="button"
        >
          {playing && available ? (
            <Pause aria-hidden="true" className="h-3 w-3" />
          ) : (
            <Play aria-hidden="true" className="ml-0.5 h-3 w-3" />
          )}
        </button>
        <div className="relative min-w-0 flex-1">
          <div
            aria-hidden="true"
            className="h-1 overflow-hidden rounded-full bg-border-input"
          >
            <span
              className="block h-full rounded-full bg-brand-700"
              style={{ width: `${progress}%` }}
            />
          </div>
          <input
            aria-label="Seek in call recording"
            className="absolute inset-x-0 top-1/2 h-4 w-full -translate-y-1/2 cursor-pointer opacity-0 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed"
            disabled={!available || duration <= 0}
            max={Math.max(duration, 1)}
            min={0}
            onChange={(event) => seekTo(event.target.value)}
            step={1}
            type="range"
            value={Math.min(currentTime, Math.max(duration, 1))}
          />
        </div>
        <time
          className="shrink-0 text-xs tabular-nums text-text-2"
          aria-label={
            available
              ? `Recording position ${formatTime(currentTime)} of ${formatTime(duration)}`
              : "Recording duration 00:00"
          }
        >
          {available
            ? `${formatTime(currentTime)} / ${formatTime(duration)}`
            : "00:00"}
        </time>
      </div>
      {available && (
        <audio
          className="sr-only"
          onDurationChange={(event) => {
            const audioDuration = event.currentTarget.duration;
            setMetadataDuration(
              Number.isFinite(audioDuration) ? audioDuration : 0,
            );
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(duration);
          }}
          onError={() => {
            setPlaying(false);
            setPlaybackError("Unable to load this recording.");
          }}
          onLoadedMetadata={(event) => {
            const audioDuration = event.currentTarget.duration;
            setMetadataDuration(
              Number.isFinite(audioDuration) ? audioDuration : 0,
            );
          }}
          onTimeUpdate={(event) =>
            setCurrentTime(event.currentTarget.currentTime)
          }
          preload="metadata"
          ref={audioRef}
          src={`/api/calls/${encodeURIComponent(callId)}/recording?recordingId=${encodeURIComponent(recording.id)}`}
        />
      )}
      {playbackError && (
        <p aria-live="polite" className="mt-1 text-xs text-status-missed-text">
          {playbackError}
        </p>
      )}
    </div>
  );
}
