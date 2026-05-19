import { useEffect, useState } from "react";
import { useRecordingSpace } from "../../hooks/use-recording-space";
import { useMicLevel } from "../../hooks/use-mic-level";

export function TestRecordingPage() {
  const r = useRecordingSpace();
  const [packetCount, setPacketCount] = useState(0);
  const level = useMicLevel(r.stream);

  useEffect(() => {
    return r.engine.addListener(() => setPacketCount((c) => c + 1));
  }, [r.engine]);

  return (
    <div className="p-4 space-y-3 max-w-xl mx-auto">
      <h1 className="text-xl font-semibold">Test: Recording space</h1>
      <div>Status: {r.status}</div>
      <div>Mime: {r.mimeType}</div>
      <div>Mic level: {level.toFixed(3)}</div>
      <div>Packets emitted: {packetCount}</div>
      <div>Buffer count (IndexedDB): {r.bufferCount}</div>
      <div className="flex gap-2">
        <button
          className="bg-emerald-500 rounded px-3 py-2"
          onClick={() => void r.start(null)}
        >
          Start
        </button>
        <button
          className="bg-rose-500 rounded px-3 py-2"
          onClick={() => r.stop()}
        >
          Stop
        </button>
        <button
          className="bg-slate-700 rounded px-3 py-2"
          onClick={() => r.engine.setOnline(false)}
        >
          Go offline
        </button>
        <button
          className="bg-slate-700 rounded px-3 py-2"
          onClick={() => r.engine.setOnline(true)}
        >
          Go online
        </button>
      </div>
    </div>
  );
}

export default TestRecordingPage;
