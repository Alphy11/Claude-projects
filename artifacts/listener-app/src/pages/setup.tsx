import { useEffect, useState } from "react";
import { useLocation } from "wouter";

interface SetupContext {
  names: string;
  keywords: string;
  expectedSpeakers: number;
  notes: string;
}

const STORAGE_KEY = "listener-context-v2";
const DEFAULTS: SetupContext = {
  names: "",
  keywords: "",
  expectedSpeakers: 2,
  notes: "",
};

function readContext(): SetupContext {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<SetupContext>) };
  } catch {
    return DEFAULTS;
  }
}

export function SetupPage() {
  const [ctx, setCtx] = useState<SetupContext>(DEFAULTS);
  const [, navigate] = useLocation();

  useEffect(() => setCtx(readContext()), []);

  const save = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ctx));
    navigate("/");
  };

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <h1 className="text-xl font-semibold">Set up your session</h1>

      <label className="block">
        <span className="text-sm text-slate-400">Names of participants</span>
        <input
          className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
          value={ctx.names}
          onChange={(e) => setCtx({ ...ctx, names: e.target.value })}
          placeholder="Lam, Le, Tahm"
        />
      </label>

      <label className="block">
        <span className="text-sm text-slate-400">Keywords / domain terms</span>
        <input
          className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
          value={ctx.keywords}
          onChange={(e) => setCtx({ ...ctx, keywords: e.target.value })}
          placeholder="hospital, prescription"
        />
      </label>

      <label className="block">
        <span className="text-sm text-slate-400">Expected speakers (1–8)</span>
        <input
          type="number"
          min={1}
          max={8}
          className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
          value={ctx.expectedSpeakers}
          onChange={(e) =>
            setCtx({
              ...ctx,
              expectedSpeakers: Math.min(8, Math.max(1, Number(e.target.value))),
            })
          }
        />
      </label>

      <label className="block">
        <span className="text-sm text-slate-400">Notes</span>
        <textarea
          className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
          rows={4}
          value={ctx.notes}
          onChange={(e) => setCtx({ ...ctx, notes: e.target.value })}
        />
      </label>

      <button
        className="w-full bg-emerald-500 hover:bg-emerald-400 rounded px-3 py-2 font-semibold"
        onClick={save}
      >
        Start Listening
      </button>
    </div>
  );
}

export default SetupPage;
