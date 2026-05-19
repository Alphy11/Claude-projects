import { useEffect, useState } from "react";

export type DeviceClass = "headphone" | "builtin" | "unknown";

const HEADPHONE_KEYWORDS = [
  "airpod",
  "headphone",
  "headset",
  "bluetooth",
  "wireless",
  "earphone",
  "buds",
];
const BUILTIN_KEYWORDS = ["built-in", "internal", "default", "macbook", "iphone"];

export function classifyDevice(label: string): DeviceClass {
  const l = label.toLowerCase();
  if (HEADPHONE_KEYWORDS.some((k) => l.includes(k))) return "headphone";
  if (BUILTIN_KEYWORDS.some((k) => l.includes(k))) return "builtin";
  return "unknown";
}

export const supportsSinkId =
  typeof HTMLAudioElement !== "undefined" &&
  "setSinkId" in HTMLAudioElement.prototype;

export interface UseAudioDevicesReturn {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  defaultMicDeviceId: string | null;
  defaultTranscriptionOutputDeviceId: string | null;
  defaultTranslationMicDeviceId: string | null;
  defaultTranslationOutputDeviceId: string | null;
  refresh: () => Promise<void>;
}

function pick(devices: MediaDeviceInfo[], preferred: DeviceClass): string | null {
  const match = devices.find((d) => classifyDevice(d.label) === preferred);
  if (match) return match.deviceId;
  return devices[0]?.deviceId ?? null;
}

export function useAudioDevices(): UseAudioDevicesReturn {
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);

  const refresh = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    setInputs(all.filter((d) => d.kind === "audioinput"));
    setOutputs(all.filter((d) => d.kind === "audiooutput"));
  };

  useEffect(() => {
    void refresh();
    if (!navigator.mediaDevices?.addEventListener) return;
    const handler = () => void refresh();
    navigator.mediaDevices.addEventListener("devicechange", handler);
    return () => navigator.mediaDevices.removeEventListener("devicechange", handler);
  }, []);

  return {
    inputs,
    outputs,
    defaultMicDeviceId: pick(inputs, "builtin"),
    defaultTranscriptionOutputDeviceId: pick(outputs, "headphone"),
    defaultTranslationMicDeviceId: pick(inputs, "headphone"),
    defaultTranslationOutputDeviceId: pick(outputs, "builtin"),
    refresh,
  };
}

export async function trySetSinkId(
  audio: HTMLAudioElement,
  deviceId: string,
): Promise<void> {
  const el = audio as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (typeof el.setSinkId === "function") {
    await el.setSinkId(deviceId).catch(() => {});
  }
}
