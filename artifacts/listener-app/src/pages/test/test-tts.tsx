import { useEffect, useRef, useState } from "react";
import { TtsQueue, type TtsCursorState } from "../../lib/tts-queue";

export function TestTtsPage() {
  const [text, setText] = useState("Xin chào, đây là một bài kiểm tra.");
  const [voice, setVoice] = useState("");
  const [cursor, setCursor] = useState<TtsCursorState>({
    playedTags: new Set(),
    queuedTags: new Set(),
    playingTag: null,
  });
  const [playing, setPlaying] = useState(false);
  const queueRef = useRef<TtsQueue | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    queueRef.current = new TtsQueue({
      fetchAudio: async (t, v, l) => {
        const res = await fetch("/api/tts/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: t, voice: v, lang: l, format: "mp3" }),
        });
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      },
      createAudio: (url) => new Audio(url),
      onPlayingChange: setPlaying,
      getVoice: () => voice,
      getSpeed: () => 1.0,
      getLang: () => "vi",
      getAudioContext: () => ctxRef.current,
    });
    return queueRef.current.subscribeToCursor(setCursor);
  }, [voice]);

  const enqueue = async () => {
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    if (ctxRef.current.state === "suspended") await ctxRef.current.resume();
    queueRef.current?.enqueue(text, voice, "vi");
  };

  return (
    <div className="p-4 max-w-xl mx-auto space-y-3">
      <h1 className="text-xl font-semibold">Test: TTS Queue</h1>
      <input
        className="w-full bg-slate-800 rounded px-3 py-2"
        value={voice}
        onChange={(e) => setVoice(e.target.value)}
        placeholder="Voice ID"
      />
      <textarea
        className="w-full bg-slate-800 rounded px-3 py-2"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex gap-2">
        <button
          className="bg-emerald-500 rounded px-3 py-2"
          onClick={() => void enqueue()}
        >
          Enqueue
        </button>
        <button
          className="bg-rose-500 rounded px-3 py-2"
          onClick={() => queueRef.current?.stop()}
        >
          Stop
        </button>
      </div>
      <div className="text-sm text-slate-400">
        Playing: {playing ? "yes" : "no"} · Queued: {cursor.queuedTags.size} · Played: {cursor.playedTags.size}
      </div>
    </div>
  );
}

export default TestTtsPage;
