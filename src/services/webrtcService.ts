import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CallSession, UserProfile, UserSettings } from '../types';

export interface ActiveCallMedia {
  localStream: MediaStream | null;
  remoteStream: MediaStream;
  screenStream: MediaStream | null;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  connectionState: RTCPeerConnectionState;
}

export class WebRTCCallManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private remoteStream: MediaStream = new MediaStream();
  private callId: string | null = null;
  private role: 'caller' | 'callee' | null = null;
  private unsubCall: Unsubscribe | null = null;
  private unsubRemoteCandidates: Unsubscribe | null = null;
  private facingMode: 'user' | 'environment' = 'user';
  private isMicMuted = false;
  private isCameraOff = false;
  private isScreenSharing = false;
  private remoteDescSet = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private onStateChange: (media: ActiveCallMedia) => void;
  private onCallEndedExternally: (status: CallSession['status']) => void;

  constructor(
    onStateChange: (media: ActiveCallMedia) => void,
    onCallEndedExternally: (status: CallSession['status']) => void
  ) {
    this.onStateChange = onStateChange;
    this.onCallEndedExternally = onCallEndedExternally;
  }

  private buildIceServers(settings?: UserSettings): RTCConfiguration {
    const iceServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ];
    if (settings?.turnServerUrl?.trim()) {
      iceServers.push({
        urls: settings.turnServerUrl.trim(),
        username: settings.turnUsername || undefined,
        credential: settings.turnCredential || undefined,
      });
    }
    return { iceServers, iceCandidatePoolSize: 10 };
  }

  private emitState() {
    this.onStateChange({
      localStream: this.localStream,
      remoteStream: this.remoteStream,
      screenStream: this.screenStream,
      isMicMuted: this.isMicMuted,
      isCameraOff: this.isCameraOff,
      isScreenSharing: this.isScreenSharing,
      facingMode: this.facingMode,
      connectionState: this.pc?.connectionState || 'new',
    });
  }

  private setupPeerConnection(callId: string, uid: string, settings?: UserSettings) {
    const pc = new RTCPeerConnection(this.buildIceServers(settings));
    this.pc = pc;
    this.remoteStream = new MediaStream();
    this.remoteDescSet = false;
    this.pendingCandidates = [];

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
          this.remoteStream.addTrack(track);
        }
      });
      if (event.streams.length === 0 && event.track) {
        this.remoteStream.addTrack(event.track);
      }
      this.emitState();
    };

    pc.onicecandidate = async (event) => {
      if (!event.candidate || !this.role) return;
      const subcol = this.role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
      try {
        await addDoc(collection(db, 'calls', callId, subcol), {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
          senderId: uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('ICE candidate write error:', err);
      }
    };

    pc.onconnectionstatechange = () => {
      this.emitState();
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        try {
          pc.restartIce();
        } catch {
          // ignore if closed
        }
      }
    };

    return pc;
  }

  private listenRemoteCandidates(callId: string) {
    const targetSubcol = this.role === 'caller' ? 'calleeCandidates' : 'callerCandidates';
    this.unsubRemoteCandidates = onSnapshot(
      collection(db, 'calls', callId, targetSubcol),
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const data = change.doc.data();
            const candidateInit: RTCIceCandidateInit = {
              candidate: data.candidate,
              sdpMid: data.sdpMid,
              sdpMLineIndex: data.sdpMLineIndex,
            };
            if (this.pc && this.remoteDescSet) {
              this.pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
            } else {
              this.pendingCandidates.push(candidateInit);
            }
          }
        });
      },
      (err) => {
        console.warn('Remote ICE candidate listener warning:', err);
      }
    );
  }

  private async flushPendingCandidates() {
    if (!this.pc) return;
    for (const c of this.pendingCandidates) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore stale candidate
      }
    }
    this.pendingCandidates = [];
  }

  async startOutgoingCall(params: {
    caller: UserProfile;
    callee: UserProfile;
    callType: 'voice' | 'video';
    conversationId: string;
    settings?: UserSettings;
  }): Promise<CallSession> {
    this.cleanup();
    const callId = `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    this.callId = callId;
    this.role = 'caller';
    this.isMicMuted = false;
    this.isCameraOff = params.callType === 'voice';
    this.isScreenSharing = false;

    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: params.callType === 'video' ? { facingMode: this.facingMode } : false,
    });

    const pc = this.setupPeerConnection(callId, params.caller.uid, params.settings);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    const callDoc: Omit<CallSession, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      id: callId,
      callerId: params.caller.uid,
      callerName: params.caller.displayName || params.caller.username,
      callerPhoto: params.caller.photoURL || '',
      calleeId: params.callee.uid,
      calleeName: params.callee.displayName || params.callee.username,
      calleePhoto: params.callee.photoURL || '',
      participantUids: [params.caller.uid, params.callee.uid],
      conversationId: params.conversationId,
      callType: params.callType,
      status: 'ringing',
      screenSharingBy: '',
      offer: { type: offer.type, sdp: offer.sdp || '' },
      answer: null,
      durationSec: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'calls', callId), callDoc);
    } catch (err) {
      this.cleanup();
      handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
    }

    this.listenRemoteCandidates(callId);
    this.unsubCall = onSnapshot(
      doc(db, 'calls', callId),
      async (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as CallSession;
        if (data.status === 'ended' || data.status === 'rejected' || data.status === 'missed') {
          this.onCallEndedExternally(data.status);
          return;
        }
        if (data.answer && this.pc && !this.remoteDescSet) {
          await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          this.remoteDescSet = true;
          await this.flushPendingCandidates();
        } else if (data.answer && this.pc && this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `calls/${callId}`);
      }
    );

    this.emitState();
    return callDoc as unknown as CallSession;
  }

  async acceptIncomingCall(call: CallSession, currentUser: UserProfile, settings?: UserSettings): Promise<void> {
    this.cleanup();
    this.callId = call.id;
    this.role = 'callee';
    this.isMicMuted = false;
    this.isCameraOff = call.callType === 'voice';
    this.isScreenSharing = false;

    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: call.callType === 'video' ? { facingMode: this.facingMode } : false,
    });

    const pc = this.setupPeerConnection(call.id, currentUser.uid, settings);

    if (call.offer) {
      await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
      this.remoteDescSet = true;
    }

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    try {
      await updateDoc(doc(db, 'calls', call.id), {
        status: 'active',
        answer: { type: answer.type, sdp: answer.sdp || '' },
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      this.cleanup();
      handleFirestoreError(err, OperationType.UPDATE, `calls/${call.id}`);
    }

    await this.flushPendingCandidates();
    this.listenRemoteCandidates(call.id);

    this.unsubCall = onSnapshot(
      doc(db, 'calls', call.id),
      async (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as CallSession;
        if (data.status === 'ended' || data.status === 'rejected' || data.status === 'missed') {
          this.onCallEndedExternally(data.status);
          return;
        }
        // Handle mid-call SDP renegotiation (e.g., caller starts screen share during voice call)
        if (data.offer && this.pc && data.offer.sdp !== this.pc.remoteDescription?.sdp) {
          await this.pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          const newAnswer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(newAnswer);
          await updateDoc(doc(db, 'calls', call.id), {
            answer: { type: newAnswer.type, sdp: newAnswer.sdp || '' },
            updatedAt: serverTimestamp(),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `calls/${call.id}`);
      }
    );

    this.emitState();
  }

  async rejectCall(callId: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'calls', callId), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Reject call error:', err);
    }
  }

  async endCall(callId: string, durationSec: number, wasMissed = false): Promise<void> {
    try {
      await updateDoc(doc(db, 'calls', callId), {
        status: wasMissed ? 'missed' : 'ended',
        screenSharingBy: '',
        durationSec: Math.max(0, Math.round(durationSec)),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('End call update skipped:', err);
    } finally {
      this.cleanup();
    }
  }

  toggleMic(): boolean {
    this.isMicMuted = !this.isMicMuted;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !this.isMicMuted;
    });
    this.emitState();
    return this.isMicMuted;
  }

  async toggleCamera(): Promise<boolean> {
    const existingVideo = this.localStream?.getVideoTracks() || [];
    if (existingVideo.length > 0) {
      this.isCameraOff = !this.isCameraOff;
      existingVideo.forEach((t) => {
        t.enabled = !this.isCameraOff;
      });
    } else if (this.localStream && this.pc) {
      // Upgraded from voice call -> acquire video track
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.facingMode },
      });
      const videoTrack = camStream.getVideoTracks()[0];
      this.localStream.addTrack(videoTrack);
      const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(videoTrack);
      } else {
        this.pc.addTrack(videoTrack, this.localStream);
        await this.renegotiateOffer();
      }
      this.isCameraOff = false;
    }
    this.emitState();
    return this.isCameraOff;
  }

  async switchCamera(): Promise<void> {
    if (!this.localStream || !this.pc) return;
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    const nextStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: this.facingMode } },
    });
    const newTrack = nextStream.getVideoTracks()[0];
    if (!newTrack) return;

    const oldTracks = this.localStream.getVideoTracks();
    oldTracks.forEach((t) => {
      t.stop();
      this.localStream?.removeTrack(t);
    });
    this.localStream.addTrack(newTrack);
    newTrack.enabled = !this.isCameraOff;

    const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender && !this.isScreenSharing) {
      await videoSender.replaceTrack(newTrack);
    }
    this.emitState();
  }

  async startScreenShare(uid: string): Promise<void> {
    if (!this.pc || !this.callId) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('Screen sharing is not supported on this browser or device.');
    }

    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 } },
      audio: true,
    });
    const screenTrack = displayStream.getVideoTracks()[0];
    if (!screenTrack) return;

    this.screenStream = displayStream;
    this.isScreenSharing = true;

    const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(screenTrack);
    } else {
      this.pc.addTrack(screenTrack, displayStream);
      await this.renegotiateOffer();
    }

    screenTrack.onended = () => {
      void this.stopScreenShare();
    };

    try {
      await updateDoc(doc(db, 'calls', this.callId), {
        screenSharingBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Screen share state write warning:', err);
    }

    this.emitState();
  }

  async stopScreenShare(): Promise<void> {
    if (!this.isScreenSharing) return;
    this.isScreenSharing = false;
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;

    if (this.pc) {
      const camTrack = this.localStream?.getVideoTracks()[0] || null;
      const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(camTrack);
      }
    }

    if (this.callId) {
      try {
        await updateDoc(doc(db, 'calls', this.callId), {
          screenSharingBy: '',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Call may already be ending
      }
    }
    this.emitState();
  }

  private async renegotiateOffer() {
    if (!this.pc || !this.callId) return;
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    await updateDoc(doc(db, 'calls', this.callId), {
      offer: { type: offer.type, sdp: offer.sdp || '' },
      updatedAt: serverTimestamp(),
    });
  }

  cleanup() {
    this.unsubCall?.();
    this.unsubCall = null;
    this.unsubRemoteCandidates?.();
    this.unsubRemoteCandidates = null;

    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;

    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;

    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }

    this.remoteStream = new MediaStream();
    this.callId = null;
    this.role = null;
    this.isMicMuted = false;
    this.isCameraOff = false;
    this.isScreenSharing = false;
    this.remoteDescSet = false;
    this.pendingCandidates = [];
  }
}
