interface MicStatusBarProps {
  level: number;
  bufferCount: number;
}

export function MicStatusBar({ level, bufferCount }: MicStatusBarProps) {
  const pct = Math.round(level * 100);
  const color =
    bufferCount > 20
      ? "bg-red-500"
      : bufferCount > 5
      ? "bg-yellow-500"
      : "bg-emerald-500";

  return (
    <div className="flex items-center gap-2 text-xs text-slate-400">
      <div className="flex-1 h-2 rounded bg-slate-800 overflow-hidden">
        <div
          className={`h-full ${color} transition-[width] duration-75`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {bufferCount > 0 ? (
        <span className="tabular-nums">{bufferCount} buffered</span>
      ) : null}
    </div>
  );
}
