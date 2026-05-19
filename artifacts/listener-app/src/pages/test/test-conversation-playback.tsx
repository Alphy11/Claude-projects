import { useEffect, useState } from "react";
import type { SavedConversation } from "../../modules/types";

export function TestConversationPlaybackPage() {
  const [saved, setSaved] = useState<SavedConversation[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("vlf_saved_conversations");
      setSaved(raw ? (JSON.parse(raw) as SavedConversation[]) : []);
    } catch {
      setSaved([]);
    }
  }, []);

  const current = saved.find((s) => s.id === active);

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-3">
      <h1 className="text-xl font-semibold">Test: Conversation playback</h1>
      <ul className="space-y-1">
        {saved.map((s) => (
          <li key={s.id}>
            <button
              className="text-emerald-400 hover:underline"
              onClick={() => setActive(s.id)}
            >
              {new Date(s.savedAt).toLocaleString()} — {s.chunks.length} chunks
            </button>
          </li>
        ))}
      </ul>
      {current ? (
        <div className="space-y-2">
          {current.chunks.map((c) => (
            <div key={c.id} className="rounded bg-slate-900 p-2">
              <div className="text-xs text-emerald-400">{c.speaker}</div>
              <div>{c.original}</div>
              <div className="text-slate-400">{c.translation}</div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default TestConversationPlaybackPage;
