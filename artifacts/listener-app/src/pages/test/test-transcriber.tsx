import { useState } from "react";
import { useTranscriber } from "../../hooks/use-transcriber";
import { useRecordingSpace } from "../../hooks/use-recording-space";
import type { PartialBlock, SpeakerChunk } from "../../modules/types";

export function TestTranscriberPage() {
  const r = useRecordingSpace();
  const [partials, setPartials] = useState<PartialBlock[]>([]);
  const [chunks, setChunks] = useState<SpeakerChunk[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const t = useTranscriber({
    onPartial: setPartials,
    onCommitted: (newChunks) => setChunks((c) => [...c, ...newChunks]),
    onError: (e) => setErr(e.message),
  });

  const start = async () => {
    t.connect({
      mode: "vi-en",
      deviceId: "test-device",
      recordConversations: false,
      audioMimeType: r.mimeType,
      conversationId: crypto.randomUUID(),
    });
    await r.start(null);
    r.engine.addListener((blob) => t.sendAudio(blob));
  };

  return (
    <div className="p-4 space-y-3 max-w-xl mx-auto">
      <h1 className="text-xl font-semibold">Test: Transcriber</h1>
      <div>Status: {t.status}</div>
      {err ? <div className="text-rose-400">Error: {err}</div> : null}
      <div className="flex gap-2">
        <button
          className="bg-emerald-500 rounded px-3 py-2"
          onClick={() => void start()}
        >
          Start
        </button>
        <button
          className="bg-rose-500 rounded px-3 py-2"
          onClick={() => {
            r.stop();
            t.disconnect();
          }}
        >
          Stop
        </button>
      </div>
      <h2 className="font-semibold">Partial</h2>
      <pre className="bg-slate-900 p-3 rounded text-xs">
        {JSON.stringify(partials, null, 2)}
      </pre>
      <h2 className="font-semibold">Committed chunks</h2>
      <pre className="bg-slate-900 p-3 rounded text-xs">
        {JSON.stringify(chunks, null, 2)}
      </pre>
    </div>
  );
}

export default TestTranscriberPage;
