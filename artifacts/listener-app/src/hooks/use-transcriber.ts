import { useEffect, useMemo, useRef, useState } from "react";
import {
  TranscriberDriver,
  type TranscriberCallbacks,
  type TranscriberConfig,
} from "../modules/transcriber";
import type { TranscriberStatus } from "../modules/types";

export interface UseTranscriberReturn {
  status: TranscriberStatus;
  connect: (cfg: TranscriberConfig, preserveHistory?: boolean) => void;
  disconnect: () => void;
  sendAudio: (data: Blob) => boolean;
  sendFinish: () => void;
}

export function useTranscriber(callbacks: TranscriberCallbacks): UseTranscriberReturn {
  const driver = useMemo(() => new TranscriberDriver(), []);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const [status, setStatus] = useState<TranscriberStatus>("idle");

  useEffect(() => driver.subscribeStatus(setStatus), [driver]);
  useEffect(() => () => driver.disconnect(), [driver]);

  return {
    status,
    connect: (cfg, preserveHistory) =>
      driver.connect(cfg, callbacksRef.current, preserveHistory),
    disconnect: () => driver.disconnect(),
    sendAudio: (data) => driver.sendAudio(data),
    sendFinish: () => driver.sendFinish(),
  };
}
