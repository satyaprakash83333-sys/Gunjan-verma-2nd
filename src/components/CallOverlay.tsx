import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Phone,
  PhoneOff,
  PictureInPicture2,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ActiveCallMedia } from '../services/webrtcService';
import { CallSession, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { formatDuration } from '../utils/formatters';

interface CallOverlayProps {
  currentUser: UserProfile;
  call: CallSession;
  media: ActiveCallMedia | null;
  isIncomingRinging: boolean;
  onAccept: () => void;
  onReject: () => void;
  onEnd: (durationSec: number) => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  currentUser,
  call,
  media,
  isIncomingRinging,
  onAccept,
  onReject,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
}) => {
  const [durationSec, setDurationSec] = useState(0);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const isCaller = call.callerId === currentUser.uid;
  const peerName = isCaller ? call.calleeName : call.callerName;
  const peerPhoto = isCaller ? call.calleePhoto : call.callerPhoto;

  // Call duration timer when active
  useEffect(() => {
    if (call.status !== 'active') {
      setDurationSec(0);
      return;
    }
    const started = Date.now();
    const id = window.setInterval(() => {
      setDurationSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [call.status]);

  // Attach media streams to video/audio elements
  useEffect(() => {
    if (!media) return;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = media.remoteStream;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = media.remoteStream;
      remoteAudioRef.current.muted = speakerMuted;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = media.isScreenSharing
        ? media.screenStream
        : media.localStream;
    }
  }, [media, speakerMuted]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore on unsupported mobile webviews
    }
  };

  const handlePictureInPicture = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (remoteVideoRef.current && document.pictureInPictureEnabled) {
        await remoteVideoRef.current.requestPictureInPicture();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Picture-in-Picture unavailable.');
    }
  };

  const handleScreenShareClick = async () => {
    setErrorMsg('');
    try {
      await onToggleScreenShare();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Screen sharing permission was declined or unsupported.'
      );
    }
  };

  // Incoming Ringing Modal
  if (isIncomingRinging) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-6 text-white">
        <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="flex flex-col items-center gap-4">
            <Avatar src={peerPhoto} name={peerName} size="xl" />
            <div>
              <h2 className="text-2xl font-bold font-display">{peerName}</h2>
              <p className="text-sm text-teal-400 mt-1">
                Incoming {call.callType === 'video' ? 'Video Call' : 'Voice Call'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-8 pt-2">
            <button
              type="button"
              onClick={onReject}
              className="flex flex-col items-center gap-2 group"
            >
              <span className="w-16 h-16 rounded-full bg-rose-600 group-hover:bg-rose-700 flex items-center justify-center transition-colors shadow-lg">
                <PhoneOff className="w-7 h-7 text-white" />
              </span>
              <span className="text-xs text-slate-300">Decline</span>
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="flex flex-col items-center gap-2 group"
            >
              <span className="w-16 h-16 rounded-full bg-emerald-600 group-hover:bg-emerald-700 flex items-center justify-center transition-colors shadow-lg">
                {call.callType === 'video' ? (
                  <Video className="w-7 h-7 text-white" />
                ) : (
                  <Phone className="w-7 h-7 text-white" />
                )}
              </span>
              <span className="text-xs text-slate-300">Accept</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const remoteHasVideo = Boolean(
    media?.remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const remoteIsSharing = Boolean(call.screenSharingBy && call.screenSharingBy !== currentUser.uid);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between overflow-hidden"
    >
      {/* Hidden audio tag ensures voice audio plays even when video is off */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Top Status Bar */}
      <div className="relative z-20 px-4 sm:px-6 py-4 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={peerPhoto} name={peerName} size="sm" />
          <div className="min-w-0">
            <h3 className="text-base font-semibold truncate">{peerName}</h3>
            <p className="text-xs text-slate-300 font-mono-tabular">
              {call.status === 'ringing'
                ? 'Calling...'
                : media?.connectionState === 'connected'
                  ? formatDuration(durationSec)
                  : media?.connectionState === 'connecting'
                    ? 'Connecting...'
                    : media?.connectionState === 'disconnected'
                      ? 'Reconnecting...'
                      : formatDuration(durationSec)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {media?.isScreenSharing && (
            <span className="px-3 py-1 rounded-lg bg-teal-600/90 text-xs font-medium flex items-center gap-1.5">
              <MonitorUp className="w-3.5 h-3.5" />
              <span>Sharing Screen</span>
            </span>
          )}
          {remoteIsSharing && (
            <span className="px-3 py-1 rounded-lg bg-sky-600/90 text-xs font-medium flex items-center gap-1.5">
              <MonitorUp className="w-3.5 h-3.5" />
              <span>{peerName} is sharing screen</span>
            </span>
          )}
          {remoteHasVideo && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => void handlePictureInPicture()}
              aria-label="Picture in Picture"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            >
              <PictureInPicture2 className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-5 h-5" />
            ) : (
              <Maximize2 className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`w-full h-full ${
            remoteIsSharing ? 'object-contain bg-black' : 'object-cover'
          } ${remoteHasVideo ? 'block' : 'hidden'}`}
        />

        {!remoteHasVideo && (
          <div className="flex flex-col items-center gap-4 text-center px-6">
            <Avatar src={peerPhoto} name={peerName} size="xl" className="w-28 h-28 text-3xl" />
            <div>
              <h2 className="text-2xl font-bold font-display">{peerName}</h2>
              <p className="text-sm text-slate-400 mt-1">
                {call.status === 'ringing'
                  ? 'Ringing...'
                  : call.callType === 'voice'
                    ? 'Voice call in progress'
                    : 'Waiting for remote video...'}
              </p>
            </div>
          </div>
        )}

        {/* Picture-in-Picture Local Self View */}
        {(media?.isScreenSharing ||
          (call.callType === 'video' && !media?.isCameraOff) ||
          (media?.localStream?.getVideoTracks().length || 0) > 0) && (
          <div className="absolute bottom-4 right-4 w-28 sm:w-40 aspect-[3/4] sm:aspect-video rounded-2xl overflow-hidden border border-white/20 bg-slate-900 shadow-2xl z-20">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${
                media?.facingMode === 'user' && !media?.isScreenSharing ? '-scale-x-100' : ''
              }`}
            />
          </div>
        )}

        {errorMsg && (
          <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-auto max-w-md px-4 py-2.5 rounded-xl bg-rose-950/90 border border-rose-700 text-xs text-rose-200 z-30">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Bottom Call Controls */}
      <div className="relative z-20 px-4 py-6 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
        <div className="max-w-lg mx-auto flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={media?.isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              media?.isMicMuted
                ? 'bg-white text-slate-900'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {media?.isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setSpeakerMuted((p) => !p)}
            aria-label={speakerMuted ? 'Turn speaker on' : 'Mute speaker'}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              speakerMuted
                ? 'bg-white text-slate-900'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={media?.isCameraOff ? 'Turn camera on' : 'Turn camera off'}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              media?.isCameraOff
                ? 'bg-white text-slate-900'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {media?.isCameraOff ? (
              <VideoOff className="w-5 h-5" />
            ) : (
              <Video className="w-5 h-5" />
            )}
          </button>

          {!media?.isCameraOff && (
            <button
              type="button"
              onClick={onSwitchCamera}
              aria-label="Switch front and back camera"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleScreenShareClick()}
            aria-label={media?.isScreenSharing ? 'Stop screen sharing' : 'Share screen'}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              media?.isScreenSharing
                ? 'bg-teal-500 text-white'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {media?.isScreenSharing ? (
              <MonitorOff className="w-5 h-5" />
            ) : (
              <MonitorUp className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onEnd(durationSec)}
            aria-label="End call"
            className="w-14 h-12 sm:w-16 sm:h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors shadow-lg"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
