import { useSettings } from "../../modules/settings";
import { useAudioDevices } from "../../hooks/use-audio-devices";

export function TestSettingsPage() {
  const s = useSettings();
  const devices = useAudioDevices();

  return (
    <div className="p-4 space-y-3 max-w-xl mx-auto">
      <h1 className="text-xl font-semibold">Test: Settings</h1>
      <pre className="bg-slate-900 p-3 rounded text-xs overflow-x-auto">
        {JSON.stringify(s, null, 2)}
      </pre>
      <h2 className="font-semibold">Inputs</h2>
      <ul className="text-sm">
        {devices.inputs.map((d) => (
          <li key={d.deviceId}>
            {d.label || d.deviceId.slice(0, 12)} ({d.kind})
          </li>
        ))}
      </ul>
      <h2 className="font-semibold">Outputs</h2>
      <ul className="text-sm">
        {devices.outputs.map((d) => (
          <li key={d.deviceId}>
            {d.label || d.deviceId.slice(0, 12)} ({d.kind})
          </li>
        ))}
      </ul>
      <button
        className="bg-emerald-500 rounded px-3 py-2"
        onClick={() => void devices.refresh()}
      >
        Refresh
      </button>
    </div>
  );
}

export default TestSettingsPage;
