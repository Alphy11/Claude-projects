import type { PartialBlock, SpeakerChunk } from "../modules/types";

interface TranscriptionDisplayProps {
  chunks: SpeakerChunk[];
  partialBlocks: PartialBlock[];
  speakerAssignments: Map<string, string>;
  filterTranscript: boolean;
  onPickSpeaker: (raw: string) => void;
  onTapVi: (text: string) => void;
}

function speakerLabel(
  raw: string,
  assignments: Map<string, string>,
): string {
  return assignments.get(raw) ?? raw;
}

export function TranscriptionDisplay({
  chunks,
  partialBlocks,
  speakerAssignments,
  filterTranscript,
  onPickSpeaker,
  onTapVi,
}: TranscriptionDisplayProps) {
  return (
    <div className="space-y-4">
      {chunks.map((c) => (
        <div key={c.id} className="rounded-lg bg-slate-900/60 p-3">
          <button
            className="text-xs font-semibold text-emerald-400 mb-1"
            onClick={() => onPickSpeaker(c.speaker)}
          >
            {speakerLabel(c.speaker, speakerAssignments)}
          </button>
          {!filterTranscript && c.original ? (
            <p
              className="text-base text-slate-100"
              onClick={() => onTapVi(c.original)}
            >
              {c.original}
            </p>
          ) : null}
          {c.translation ? (
            <p className="text-base text-slate-300 mt-1">{c.translation}</p>
          ) : null}
        </div>
      ))}

      {partialBlocks.length > 0 ? (
        <div className="rounded-lg bg-slate-900/40 p-3 border border-slate-800">
          {partialBlocks.map((b, i) => (
            <div key={i}>
              <div className="text-xs text-slate-500">
                {speakerLabel(b.speaker, speakerAssignments)}
              </div>
              <div className="text-slate-300">{b.text}</div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
