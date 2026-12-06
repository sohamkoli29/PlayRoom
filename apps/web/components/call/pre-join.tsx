"use client";

import { useEffect, useRef, useState } from "react";
import { useTrackVolume } from "@livekit/components-react";
import {
  MediaDeviceFailure,
  VideoPresets,
  createLocalAudioTrack,
  createLocalVideoTrack,
  type LocalAudioTrack,
  type LocalVideoTrack,
} from "livekit-client";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { canPickSpeaker } from "@/lib/call-prefs";
import { useCallStore } from "@/store/call-store";
import { reportDeviceError, useCall } from "./call-provider";
import { DeviceSelect } from "./device-select";

/** Camera preview, mic meter, device pickers and toggles before joining the call. */
export function PreJoin() {
  const { join, selectDevice, toggleMic, toggleCamera } = useCall();
  const prefs = useCallStore((s) => s.prefs);
  const [videoTrack, setVideoTrack] = useState<LocalVideoTrack | null>(null);
  const [audioTrack, setAudioTrack] = useState<LocalAudioTrack | null>(null);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const tracksRef = useRef<{ video?: LocalVideoTrack; audio?: LocalAudioTrack }>({});
  const showSpeaker = canPickSpeaker();

  useEffect(() => {
    if (!prefs.camOn) return;
    let cancelled = false;
    let started: LocalVideoTrack | undefined;
    createLocalVideoTrack({
      deviceId: prefs.videoInput ?? undefined,
      resolution: VideoPresets.h360.resolution,
    })
      .then((track) => {
        if (cancelled) return track.stop();
        started = track;
        tracksRef.current.video = track;
        setCameraBlocked(false);
        setVideoTrack(track);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCameraBlocked(MediaDeviceFailure.getFailure(error) === MediaDeviceFailure.PermissionDenied);
        reportDeviceError("camera", error);
      });
    return () => {
      cancelled = true;
      started?.stop();
      setVideoTrack(null);
    };
  }, [prefs.camOn, prefs.videoInput]);

  useEffect(() => {
    if (!prefs.micOn) return;
    let cancelled = false;
    let started: LocalAudioTrack | undefined;
    createLocalAudioTrack({
      deviceId: prefs.audioInput ?? undefined,
      echoCancellation: true,
      noiseSuppression: true,
    })
      .then((track) => {
        if (cancelled) return track.stop();
        started = track;
        tracksRef.current.audio = track;
        setAudioTrack(track);
      })
      .catch((error: unknown) => !cancelled && reportDeviceError("microphone", error));
    return () => {
      cancelled = true;
      started?.stop();
      setAudioTrack(null);
    };
  }, [prefs.micOn, prefs.audioInput]);

  function onJoin() {
    // Free the preview devices so the call can open them.
    tracksRef.current.video?.stop();
    tracksRef.current.audio?.stop();
    void join();
  }

  // Device labels appear once a preview has permission, so re-list when one starts.
  const refreshKey = `${videoTrack?.mediaStreamID ?? ""}-${audioTrack?.mediaStreamID ?? ""}`;

  return (
    <div className="grid gap-4 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
          {prefs.camOn && videoTrack ? (
            <PreviewVideo track={videoTrack} />
          ) : (
            <div className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
              {!prefs.camOn ? "Camera is off" : cameraBlocked ? "Camera access is blocked" : "Starting camera…"}
            </div>
          )}
        </div>
        <MicMeter track={prefs.micOn ? audioTrack : null} />
        <div className="flex gap-2">
          <Button
            variant={prefs.micOn ? "secondary" : "destructive"}
            aria-pressed={prefs.micOn}
            onClick={() => void toggleMic()}
          >
            {prefs.micOn ? <Mic /> : <MicOff />} {prefs.micOn ? "Mic on" : "Mic off"}
          </Button>
          <Button
            variant={prefs.camOn ? "secondary" : "destructive"}
            aria-pressed={prefs.camOn}
            onClick={() => void toggleCamera()}
          >
            {prefs.camOn ? <Video /> : <VideoOff />} {prefs.camOn ? "Camera on" : "Camera off"}
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prejoin-camera">Camera</Label>
          <DeviceSelect
            id="prejoin-camera"
            kind="videoinput"
            value={prefs.videoInput}
            onChange={(id) => void selectDevice("videoinput", id)}
            refreshKey={refreshKey}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="prejoin-mic">Microphone</Label>
          <DeviceSelect
            id="prejoin-mic"
            kind="audioinput"
            value={prefs.audioInput}
            onChange={(id) => void selectDevice("audioinput", id)}
            refreshKey={refreshKey}
          />
        </div>
        {showSpeaker && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="prejoin-speaker">Speaker</Label>
            <DeviceSelect
              id="prejoin-speaker"
              kind="audiooutput"
              value={prefs.audioOutput}
              onChange={(id) => void selectDevice("audiooutput", id)}
              refreshKey={refreshKey}
            />
          </div>
        )}
        <Button size="lg" className="mt-auto" onClick={onJoin}>
          Join call
        </Button>
      </div>
    </div>
  );
}

function PreviewVideo({ track }: { track: LocalVideoTrack }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <video ref={ref} muted playsInline className="size-full -scale-x-100 object-cover" />;
}

function MicMeter({ track }: { track: LocalAudioTrack | null }) {
  const volume = useTrackVolume(track ?? undefined);
  const percent = track ? Math.min(100, Math.round(volume * 300)) : 0;
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Mic className="size-4 shrink-0" />
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label="Microphone level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full bg-emerald-500 transition-[width] duration-75" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
