import { useCallback, useEffect, useRef, useState } from 'react';

function pickSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function formatRecordingTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function useScreenRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const cleanupResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (displayStreamRef.current) {
      displayStreamRef.current.getTracks().forEach((t) => t.stop());
      displayStreamRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      cleanupResources();
    }
  }, [cleanupResources]);

  const startRecording = useCallback(async () => {
    if (isRecording) return;
    setRecordingError(null);

    if (
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      setRecordingError('Screen recording is not supported in this browser.');
      return;
    }

    let displayStream: MediaStream | null = null;
    let micStream: MediaStream | null = null;

    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      displayStreamRef.current = displayStream;

      // Capture microphone audio as well if available (non-fatal if denied)
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          micStreamRef.current = micStream;
        } catch {
          micStream = null;
        }
      }

      const tracks: MediaStreamTrack[] = [...displayStream.getVideoTracks()];
      const displayAudioTracks = displayStream.getAudioTracks();
      const micAudioTracks = micStream ? micStream.getAudioTracks() : [];

      if (displayAudioTracks.length > 0 || micAudioTracks.length > 0) {
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const destination = audioCtx.createMediaStreamDestination();

        if (displayAudioTracks.length > 0) {
          const displayAudioSource = audioCtx.createMediaStreamSource(
            new MediaStream(displayAudioTracks)
          );
          displayAudioSource.connect(destination);
        }

        if (micAudioTracks.length > 0) {
          const micSource = audioCtx.createMediaStreamSource(
            new MediaStream(micAudioTracks)
          );
          micSource.connect(destination);
        }

        tracks.push(...destination.stream.getAudioTracks());
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType })
        : new MediaRecorder(combinedStream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blobType = mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `classroom-recording-${formatRecordingTimestamp(new Date())}.webm`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        cleanupResources();
      };

      const videoTrack = displayStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopRecording();
        };
      }

      recorderRef.current = recorder;
      recorder.start(1000);
      setElapsedSeconds(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: unknown) {
      cleanupResources();
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        // User cancelled the browser share dialog — no need to show an error
        return;
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not start recording.';
      setRecordingError(msg);
    }
  }, [cleanupResources, isRecording, stopRecording]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      } else {
        cleanupResources();
      }
    };
  }, [cleanupResources]);

  return {
    isRecording,
    elapsedSeconds,
    recordingError,
    clearRecordingError: () => setRecordingError(null),
    startRecording,
    stopRecording,
  };
}
