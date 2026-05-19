import { useEffect, useRef, useState } from "react";
import { usePushToTalk } from "../hooks/use-push-to-talk";
import { trySetSinkId } from "../hooks/use-audio-devices";
import type { TranscriptionMode } from "../modules/types";

interface PushToTalkButtonProps {
  mode: TranscriptionMode;
  ttsVoice: string;
  translationMicDeviceId: string | null;
  translationOutputDeviceId: string | null;
  fetchTtsAudio: (text: string, voice: string, lang: string) => Promise<string>;
  deviceId: string;
  conversationId: string;
}

type ModalPhase = "idle" | "recording" | "result";
type TtsStatus = "loading" | "playing" | "done" | "error";

export function PushToTalkButton({
  mode,
  ttsVoice,
  translationMicDeviceId,
  translationOutputDeviceId,
  fetchTtsAudio,
  deviceId,
  conversationId,
}: PushToTalkButtonProps) {
  const ptt = usePushToTalk({
    mode,
    translationMicDeviceId,
    deviceId,
    conversationId,
  });
  const [modalPhase, setModalPhase] = useState<ModalPhase>("idle");
  const [ttsStatus, setTtsStatus] = useState<TtsStatus>("done");
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (ptt.phase === "recording") setModalPhase("recording");
    else if (ptt.phase === "idle" && (ptt.result.original || ptt.result.translation)) {
      setModalPhase("result");
    }
  }, [ptt.phase, ptt.result]);

  const playTts = async () => {
    setTtsStatus("loading");
    try {
      const tgtLang = mode.split("-")[1];
      const url = await fetchTtsAudio(ptt.result.translation, ttsVoice, tgtLang);
      const audio = new Audio(url);
      audioElRef.current = audio;
      if (translationOutputDeviceId) {
        await trySetSinkId(audio, translationOutputDeviceId);
      }
      audio.onended = () => setTtsStatus("done");
      audio.onerror = () => setTtsStatus("error");
      setTtsStatus("playing");
      await audio.play();
    } catch {
      setTtsStatus("error");
    }
  };

  return (
    <>
      <button
        className="rounded-full bg-emerald-500 hover:bg-emerald-400 px-6 py-3 font-semibold shadow-lg"
        onMouseDown={() => void ptt.start()}
        onMouseUp={() => ptt.stop()}
        onTouchStart={() => void ptt.start()}
        onTouchEnd={() => ptt.stop()}
      >
        {modalPhase === "recording" ? "Listening…" : "Hold to speak"}
      </button>

      {modalPhase === "result" ? (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-40 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 max-w-md w-full">
            <div className="text-xs text-slate-400 mb-1">You said</div>
            <div className="mb-3">{ptt.result.original}</div>
            <div className="text-xs text-slate-400 mb-1">Translation</div>
            <div className="text-emerald-300">{ptt.result.translation}</div>
            <div className="flex gap-2 mt-4">
              <button
                disabled={ttsStatus === "loading" || ttsStatus === "playing"}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded px-3 py-2"
                onClick={() => void playTts()}
              >
                {ttsStatus === "playing" ? "Playing…" : "Speak"}
              </button>
              <button
                className="flex-1 bg-slate-800 rounded px-3 py-2"
                onClick={() => setModalPhase("idle")}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
