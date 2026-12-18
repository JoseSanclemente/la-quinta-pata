import { memo, useEffect, useRef, useState } from "react";

const BAR_COUNT = 40;
const MIN_BAR_HEIGHT = 15;

type Props = {
  src: string;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

async function computePeaks(
  src: string,
): Promise<{ peaks: number[]; duration: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    const res = await fetch(src);
    const arrayBuffer = await res.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const data = audioBuffer.getChannelData(0);
    const bucketSize = Math.max(1, Math.floor(data.length / BAR_COUNT));
    const peaks = Array.from({ length: BAR_COUNT }, (_, i) => {
      const start = i * bucketSize;
      let max = 0;
      for (let j = start; j < start + bucketSize; j++) {
        const v = Math.abs(data[j] ?? 0);
        if (v > max) max = v;
      }
      return max;
    });
    const peakMax = Math.max(...peaks, 0.0001);
    return {
      peaks: peaks.map((p) => p / peakMax),
      duration: audioBuffer.duration,
    };
  } finally {
    void ctx.close();
  }
}

const Bars = memo(function Bars({
  peaks,
  className,
}: {
  peaks: number[];
  className: string;
}) {
  return peaks.map((p, i) => (
    <span
      key={i}
      className={className}
      style={{ height: `${MIN_BAR_HEIGHT + p * (100 - MIN_BAR_HEIGHT)}%` }}
    />
  ));
});

const EMPTY_PEAKS: number[] = Array(BAR_COUNT).fill(0.3);

export default function VoicePlayer({ src }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [decodedDuration, setDecodedDuration] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPeaks(null);
    setDecodedDuration(0);
    computePeaks(src)
      .then((r) => {
        if (cancelled) return;
        setPeaks(r.peaks);
        setDecodedDuration(r.duration);
      })
      .catch(() => {
        if (!cancelled) setPeaks(Array(BAR_COUNT).fill(0.5));
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setTrackWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const total =
    Number.isFinite(duration) && duration > 0 ? duration : decodedDuration;

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) audio.pause();
    else void audio.play();
  }

  function seek(clientX: number) {
    const audio = audioRef.current;
    const track = trackRef.current;
    if (!audio || !track || !total) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    audio.currentTime = ratio * total;
  }

  const progress = total ? Math.min(1, currentTime / total) : 0;
  const bars = peaks ?? EMPTY_PEAKS;

  return (
    <div className="flex w-full items-center gap-3">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pausar" : "Reproducir"}
        className="flex size-9 shrink-0 cursor-pointer items-center justify-center border-none bg-transparent text-blue"
      >
        <svg className="size-9" aria-hidden="true">
          <use href={`/icons/sprite.svg#icon-${playing ? "pause" : "play"}`} />
        </svg>
      </button>

      <span className="w-9 shrink-0 text-sm text-navy/70 tabular-nums">
        {formatTime(currentTime)}
      </span>

      <div
        ref={trackRef}
        onClick={(e) => seek(e.clientX)}
        className="relative h-9 flex-1 cursor-pointer rounded-md has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-blue"
      >
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={currentTime}
          aria-label="Posición del audio"
          aria-valuetext={`${formatTime(currentTime)} de ${formatTime(total)}`}
          onChange={(e) => {
            const audio = audioRef.current;
            if (audio) audio.currentTime = Number(e.target.value);
          }}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        />
        <div aria-hidden="true" className="absolute inset-0 flex items-center gap-[2px]">
          <Bars peaks={bars} className="flex-1 rounded-full bg-blue/25" />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${progress * 100}%` }}
        >
          <div
            className="absolute inset-y-0 left-0 flex items-center gap-[2px]"
            style={{ width: trackWidth }}
          >
            <Bars peaks={bars} className="flex-1 rounded-full bg-blue" />
          </div>
        </div>
      </div>
    </div>
  );
}
