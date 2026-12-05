"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deviceLabel, useDevices } from "./use-devices";

type Props = {
  id: string;
  kind: MediaDeviceKind;
  value: string | null;
  onChange: (deviceId: string) => void;
  refreshKey?: unknown;
};

/** Device picker for the pre-join panel. */
export function DeviceSelect({ id, kind, value, onChange, refreshKey }: Props) {
  const devices = useDevices(kind, refreshKey);
  const items = Object.fromEntries(devices.map((d, i) => [d.deviceId, deviceLabel(d, i)]));
  const current = value && items[value] ? value : (devices[0]?.deviceId ?? null);
  return (
    <Select
      items={items}
      value={current}
      onValueChange={(v) => v && onChange(v)}
      disabled={devices.length === 0}
    >
      <SelectTrigger id={id} className="w-full min-w-0">
        <SelectValue placeholder="No devices found" />
      </SelectTrigger>
      <SelectContent>
        {devices.map((d, i) => (
          <SelectItem key={d.deviceId} value={d.deviceId}>
            {deviceLabel(d, i)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
