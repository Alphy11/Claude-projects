import { useCallback, useRef, useState } from "react";
import { trySetSinkId } from "./use-audio-devices";

export type SpeakTranslateStatus =
  | "idle"
  | "recording"
  | "processing"
  | "speaking"
  | "done"
  | "error";

export interface UseSpeakTranslateOptions {
  fromLang: string;
  toLang: string;
  voice: string;
  translationOutputDeviceId: string | null;
}

interface SpeechRecognitionResult {
  transcript: string;
  isFinal: boolean;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeakTranslate(opts: UseSpeakTranslateOptions) {
  const [status, setStatus] = useState<SpeakTranslateStatus>("idle");
  const [spokenText, setSpokenText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const reset = useCallback(() => {
    setSpokenText("");
    setInterimText("");
    setTranslatedText("");
    setError(null);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError("SpeechRecognition not supported");
      setStatus("error");
      return;
    }
    reset();
    setStatus("recording");
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = true;
    r.lang = opts.fromLang;
    let finalText = "";

    r.onresult = (ev) => {
      let interim = "";
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i] as unknown as SpeechRecognitionResult & {
          0: { transcript: string };
        };
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      setSpokenText(finalText.trim());
      setInterimText(interim.trim());
    };
    r.onerror = () => {
      setError("Speech recognition error");
      setStatus("error");
    };
    r.onend = () => {
      if (!finalText.trim()) {
        setStatus("idle");
        return;
      }
      void translateAndSpeak(finalText.trim());
    };

    r.start();
    recognitionRef.current = r;
  }, [opts.fromLang, reset]);

  const stopListening = useCallback(() => {
    setStatus("processing");
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore.
    }
  }, []);

  const cancel = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore.
    }
    recognitionRef.current = null;
    try {
      audioElRef.current?.pause();
    } catch {
      // Ignore.
    }
    audioElRef.current = null;
    setStatus("idle");
  }, []);

  const translateAndSpeak = useCallback(
    async (text: string) => {
      try {
        const tRes = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, from: opts.fromLang, to: opts.toLang }),
        });
        const tJson = (await tRes.json()) as { translation: string };
        setTranslatedText(tJson.translation);

        setStatus("speaking");
        const ttsRes = await fetch("/api/tts/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: tJson.translation,
            lang: opts.toLang,
            voice: opts.voice,
            format: "mp3",
          }),
        });
        const blob = await ttsRes.blob();
        const url = URL.createObjectURL(blob);

        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContext();
        }
        const audio = new Audio(url);
        audioElRef.current = audio;

        const source = audioCtxRef.current.createMediaElementSource(audio);
        const gain = audioCtxRef.current.createGain();
        gain.gain.value = 4.0;
        const comp = audioCtxRef.current.createDynamicsCompressor();
        source.connect(gain).connect(comp).connect(audioCtxRef.current.destination);

        if (opts.translationOutputDeviceId) {
          await trySetSinkId(audio, "");
          await trySetSinkId(audio, opts.translationOutputDeviceId);
        }

        audio.onended = () => {
          URL.revokeObjectURL(url);
          setStatus("done");
        };
        await audio.play();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
        setStatus("error");
      }
    },
    [opts.fromLang, opts.toLang, opts.voice, opts.translationOutputDeviceId],
  );

  return {
    status,
    spokenText,
    interimText,
    translatedText,
    error,
    start,
    stopListening,
    cancel,
  };
}
