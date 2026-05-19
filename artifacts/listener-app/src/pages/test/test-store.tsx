import {
  TranscriptionStoreProvider,
  useChunks,
  useTranscriptionStore,
} from "../../modules/transcription-store";

function Inner() {
  const store = useTranscriptionStore();
  const chunks = useChunks();

  const add = () => {
    store.addChunk({
      speaker: `Speaker ${(chunks.length % 2) + 1}`,
      original: `Hello ${chunks.length}`,
      translation: `Xin chào ${chunks.length}`,
    });
  };

  return (
    <div className="p-4 space-y-3 max-w-xl mx-auto">
      <h1 className="text-xl font-semibold">Test: TranscriptionStore</h1>
      <div className="flex gap-2">
        <button className="bg-emerald-500 rounded px-3 py-2" onClick={add}>
          Add chunk
        </button>
        <button
          className="bg-rose-500 rounded px-3 py-2"
          onClick={() => store.clear()}
        >
          Clear
        </button>
      </div>
      <pre className="bg-slate-900 p-3 rounded text-xs">
        {JSON.stringify(chunks, null, 2)}
      </pre>
    </div>
  );
}

export function TestStorePage() {
  return (
    <TranscriptionStoreProvider>
      <Inner />
    </TranscriptionStoreProvider>
  );
}

export default TestStorePage;
