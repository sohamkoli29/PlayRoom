"use client";

import { useLocalParticipant } from "@livekit/components-react";
import { Mic, MicOff, PhoneOff, Settings2, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { canPickSpeaker } from "@/lib/call-prefs";
import { cn } from "@/lib/utils";
import { useCallStore } from "@/store/call-store";
import { useCall } from "./call-provider";
import { deviceLabel, useDevices } from "./use-devices";

/** Mic, camera, devices and "Leave call". Shortcuts M and V live in CallProvider. */
export function CallControls({ compact = false }: { compact?: boolean }) {
  const { toggleMic, toggleCamera, leave } = useCall();
  const { isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();

  const size = compact ? "icon-sm" : "icon";
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact && "gap-1.5")}>
      <ControlButton
        label={isMicrophoneEnabled ? "Mute mic (M)" : "Unmute mic (M)"}
        size={size}
        variant={isMicrophoneEnabled ? "secondary" : "destructive"}
        pressed={!isMicrophoneEnabled}
        onClick={() => void toggleMic()}
      >
        {isMicrophoneEnabled ? <Mic /> : <MicOff />}
      </ControlButton>
      <ControlButton
        label={isCameraEnabled ? "Turn camera off (V)" : "Turn camera on (V)"}
        size={size}
        variant={isCameraEnabled ? "secondary" : "destructive"}
        pressed={!isCameraEnabled}
        onClick={() => void toggleCamera()}
      >
        {isCameraEnabled ? <Video /> : <VideoOff />}
      </ControlButton>
      <DeviceMenu size={size} />
      <Button variant="outline" size={compact ? "sm" : "default"} onClick={leave}>
        <PhoneOff /> Leave call
      </Button>
    </div>
  );
}

type ButtonSize = "icon" | "icon-sm";

function ControlButton({
  label,
  size,
  variant,
  pressed,
  onClick,
  children,
}: {
  label: string;
  size: ButtonSize;
  variant: "secondary" | "destructive";
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button size={size} variant={variant} aria-label={label} aria-pressed={pressed} onClick={onClick} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function DeviceMenu({ size }: { size: ButtonSize }) {
  const { room, selectDevice } = useCall();
  const prefs = useCallStore((s) => s.prefs);
  const cameras = useDevices("videoinput");
  const mics = useDevices("audioinput");
  const speakers = useDevices("audiooutput");
  const active = (kind: MediaDeviceKind, saved: string | null, list: MediaDeviceInfo[]) =>
    room?.getActiveDevice(kind) ?? saved ?? list[0]?.deviceId ?? "";

  const groups: { kind: MediaDeviceKind; title: string; list: MediaDeviceInfo[]; value: string }[] = [
    { kind: "audioinput", title: "Microphone", list: mics, value: active("audioinput", prefs.audioInput, mics) },
    { kind: "videoinput", title: "Camera", list: cameras, value: active("videoinput", prefs.videoInput, cameras) },
  ];
  if (canPickSpeaker()) {
    groups.push({
      kind: "audiooutput",
      title: "Speaker",
      list: speakers,
      value: active("audiooutput", prefs.audioOutput, speakers),
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size={size} variant="secondary" aria-label="Choose devices" />}>
        <Settings2 />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72" align="start">
        {groups.map((group, index) => (
          <DropdownMenuGroup key={group.kind}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{group.title}</DropdownMenuLabel>
            {group.list.length === 0 ? (
              <p className="px-1.5 py-1 text-sm text-muted-foreground">No devices found</p>
            ) : (
              <DropdownMenuRadioGroup
                value={group.value}
                onValueChange={(id: string) => void selectDevice(group.kind, id)}
              >
                {group.list.map((device, i) => (
                  <DropdownMenuRadioItem key={device.deviceId} value={device.deviceId}>
                    <span className="truncate">{deviceLabel(device, i)}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            )}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
