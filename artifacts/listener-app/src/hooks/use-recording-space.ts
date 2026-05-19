import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RecordingSpaceEngine } from "../modules/recording-space";
import type { RecordingStatus } from "../modules/types";

const TIMESLICE_MS = 250;

function pickMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(c)) {
      return c;
    }
  }
  return "audio/webm";
}

export interface UseRecordingSpaceReturn {
  engine: RecordingSpaceEngine;
  status: RecordingStatus;
  bufferCount: number;
  stream: MediaStream | null;
  mimeType: string;
  start: (micDeviceId: string | null) => Promise<void>;
  stop: () => void;
  restartRecorder: () => Promise<void>;
}

export function useRecordingSpace(): UseRecordingSpaceReturn {
  const engine = useMemo(() => new RecordingSpaceEngine(), []);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micDeviceRef = useRef<string | null>(null);
  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [bufferCount, setBufferCount] = useState(0);
  const mimeType = useMemo(() => pickMimeType(), []);

  useEffect(() => engine.subscribeBufferCount(setBufferCount), [engine]);

  const stop = useCallback(() => {
    try {
      recorderRef.current?.stop();
    } catch {
      // Ignore.
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatus("idle");
  }, []);

  const startRecorder = useCallback(
    (stream: MediaStream) => {
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) engine.emitPacket(ev.data);
      };
      recorder.start(TIMESLICE_MS);
      recorderRef.current = recorder;
    },
    [engine, mimeType],
  );

  const start = useCallback(
    async (micDeviceId: string | null) => {
      stop();
      const constraints: MediaStreamConstraints = {
        audio: micDeviceId ? { deviceId: { exact: micDeviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      micDeviceRef.current = micDeviceId;
      startRecorder(stream);
      setStatus("recording");
    },
    [startRecorder, stop],
  );

  const restartRecorder = useCallback(async () => {
    try {
      recorderRef.current?.stop();
    } catch {
      // Ignore.
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const constraints: MediaStreamConstraints = {
      audio: micDeviceRef.current
        ? { deviceId: { exact: micDeviceRef.current } }
        : true,
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    streamRef.current = stream;
    startRecorder(stream);
    setStatus("recording");
  }, [startRecorder]);

  useEffect(() => () => stop(), [stop]);

  return {
    engine,
    status,
    bufferCount,
    stream: streamRef.current,
    mimeType,
    start,
    stop,
    restartRecorder,
  };
}
