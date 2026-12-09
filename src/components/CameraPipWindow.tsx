import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface CameraPipWindowProps {
  onClose: () => void;
}

export function CameraPipWindow({ onClose }: CameraPipWindowProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    maxLeft: number;
    maxTop: number;
  } | null>(null);

  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isMirrored, setIsMirrored] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorMessage('Camera API is not available in this browser.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('ready');
      } catch (err: unknown) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not access camera.';
        setStatus('error');
        setErrorMessage(msg);
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleHeaderPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const el = containerRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const maxLeft = Math.max(0, parent.clientWidth - el.offsetWidth);
    const maxTop = Math.max(0, parent.clientHeight - el.offsetHeight);

    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originLeft: el.offsetLeft,
      originTop: el.offsetTop,
      maxLeft,
      maxTop,
    };
    setIsDragging(true);
  };

  const handleHeaderPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const nextX = Math.min(drag.maxLeft, Math.max(0, drag.originLeft + (e.clientX - drag.startX)));
    const nextY = Math.min(drag.maxTop, Math.max(0, drag.originTop + (e.clientY - drag.startY)));
    setPosition({ x: nextX, y: nextY });
  };

  const stopDragging = () => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setIsDragging(false);
  };

  return (
    <aside
      ref={containerRef}
      className={`camera-pip ${isMinimized ? 'minimized' : ''} ${isDragging ? 'dragging' : ''}`}
      style={
        position
          ? { left: `${position.x}px`, top: `${position.y}px`, bottom: 'auto', right: 'auto' }
          : undefined
      }
      aria-label="Camera preview window"
    >
      <div
        className="camera-pip-header"
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        <span className="camera-pip-title">
          <span className={`camera-pip-dot ${status === 'ready' ? 'live' : ''}`} />
          Camera
        </span>
        <div className="camera-pip-actions">
          {!isMinimized && (
            <button
              type="button"
              className={`camera-pip-btn ${isMirrored ? 'active' : ''}`}
              onClick={() => setIsMirrored((prev) => !prev)}
              title="Mirror camera"
              aria-label="Mirror camera"
            >
              ⇄
            </button>
          )}
          <button
            type="button"
            className="camera-pip-btn"
            onClick={() => setIsMinimized((prev) => !prev)}
            title={isMinimized ? 'Expand camera' : 'Minimise camera'}
            aria-label={isMinimized ? 'Expand camera' : 'Minimise camera'}
          >
            {isMinimized ? '+' : '−'}
          </button>
          <button
            type="button"
            className="camera-pip-btn"
            onClick={onClose}
            title="Turn off camera"
            aria-label="Turn off camera"
          >
            ×
          </button>
        </div>
      </div>

      <div className="camera-pip-body" hidden={isMinimized}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`camera-pip-video ${isMirrored ? 'mirrored' : ''}`}
          hidden={status !== 'ready'}
        />
        {status === 'starting' && (
          <div className="camera-pip-placeholder">Starting camera...</div>
        )}
        {status === 'error' && (
          <div className="camera-pip-placeholder error">{errorMessage}</div>
        )}
      </div>
    </aside>
  );
}
