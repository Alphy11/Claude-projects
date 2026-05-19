import type { TranscriptionMode } from "../modules/types";

interface SpeakerPickerModalProps {
  rawSpeaker: string | null;
  mode: TranscriptionMode;
  currentName: string | undefined;
  onSelect: (rawSpeaker: string, name: string | null) => void;
  onClose: () => void;
}

const ROSTER_EN = ["Alex", "Jamie", "Sam", "Pat", "Quinn", "Riley"];
const ROSTER_VI = ["Lam", "Le", "Tahm", "Phương", "Hùng", "Mai"];

function rosterFor(mode: TranscriptionMode): string[] {
  if (mode.startsWith("vi") || mode.endsWith("vi")) return ROSTER_VI;
  return ROSTER_EN;
}

export function SpeakerPickerModal({
  rawSpeaker,
  mode,
  currentName,
  onSelect,
  onClose,
}: SpeakerPickerModalProps) {
  if (!rawSpeaker) return null;
  const roster = rosterFor(mode);

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-t-2xl sm:rounded-2xl p-4 w-full sm:max-w-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold mb-3">
          Name for {rawSpeaker}
          {currentName ? ` (currently: ${currentName})` : ""}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {roster.map((name) => (
            <button
              key={name}
              className="bg-slate-800 hover:bg-slate-700 rounded px-3 py-2 text-left"
              onClick={() => onSelect(rawSpeaker, name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            className="flex-1 text-sm text-slate-400 hover:text-slate-200 py-2"
            onClick={() => onSelect(rawSpeaker, null)}
          >
            Clear
          </button>
          <button
            className="flex-1 text-sm text-slate-400 hover:text-slate-200 py-2"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
