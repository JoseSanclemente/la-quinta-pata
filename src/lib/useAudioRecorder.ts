import { useCallback, useEffect, useRef, useState } from "react";

const RECORDING_LIMIT_MS = 120_000;

export function useAudioRecorder(onMicError: () => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeoutRef = useRef<number>(undefined);
  const intervalRef = useRef<number>(undefined);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  const stop = useCallback((discard = false) => {
    window.clearTimeout(timeoutRef.current);
    window.clearInterval(intervalRef.current);
    const recorder = recorderRef.current;
    if (discard) recorderRef.current = null;
    if (recorder?.state === "recording") recorder.stop();
  }, []);

  const clearRecording = useCallback(() => {
    setBlob(null);
    setUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const start = useCallback(async () => {
    clearRecording();

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!mountedRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (recorderRef.current !== recorder) {
        setRecording(false);
        return;
      }
      const recorded = new Blob(chunksRef.current, {
        type: recorder.mimeType || "audio/webm",
      });
      setBlob(recorded);
      setUrl(URL.createObjectURL(recorded));
      setRecording(false);
    };

    recorderRef.current = recorder;
    setSeconds(0);
    recorder.start();
    setRecording(true);

    const startedAt = Date.now();
    intervalRef.current = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    timeoutRef.current = window.setTimeout(() => stop(), RECORDING_LIMIT_MS);
  }, [clearRecording, stop]);

  const begin = useCallback(() => {
    if (startingRef.current || recorderRef.current?.state === "recording") return;
    startingRef.current = true;
    start()
      .catch(() => {
        setRecording(false);
        onMicError();
      })
      .finally(() => {
        startingRef.current = false;
      });
  }, [start, onMicError]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop(true);
    };
  }, [stop]);

  const reset = useCallback(() => {
    stop(true);
    clearRecording();
    setSeconds(0);
  }, [stop, clearRecording]);

  return { recording, seconds, blob, url, begin, stop, reset };
}
