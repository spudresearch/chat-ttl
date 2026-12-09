import { type ChangeEvent, type DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { SceneCanvas, type CameraMode } from './components/SceneCanvas';
import { type WhiteboardMode } from './components/ClassroomEnvironment';
import { ChatWidget } from './components/ChatWidget';
import { DrawPanel } from './components/DrawPanel';
import { CameraPipWindow } from './components/CameraPipWindow';
import { type AvatarMood } from './components/VrmAvatar';
import { useSpeech } from './hooks/useSpeech';
import { useScreenRecorder } from './hooks/useScreenRecorder';
import { askAssistant, type ChatMessage } from './services/chatApi';
import { loadPdfFromFile, type PDFDocumentProxy } from './utils/pdfLoader';
import './App.css';

const DEFAULT_VRM_URL = '/character.vrm';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome',
    role: 'assistant',
    text: 'Hi! Ask me a question below — like "Hi!" or "How is the weather?"',
    timestamp: 0,
  },
];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function App() {
  const [vrmUrl, setVrmUrl] = useState<string>(DEFAULT_VRM_URL);
  const [vrmName, setVrmName] = useState<string>('character.vrm');
  const [avatarStatus, setAvatarStatus] = useState<'loading' | 'loaded' | 'fallback'>('loading');
  const [isDragging, setIsDragging] = useState(false);

  const objectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoUrlRef = useRef<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const pdfDocumentRef = useRef<PDFDocumentProxy | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [isLoading, setIsLoading] = useState(false);
  const [isEchoMode, setIsEchoMode] = useState(false);
  const [mood, setMood] = useState<AvatarMood>('neutral');
  const moodTimerRef = useRef<number | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideCount, setSlideCount] = useState(1);
  const [cameraMode, setCameraMode] = useState<CameraMode>('classroom');
  const [whiteboardMode, setWhiteboardMode] = useState<WhiteboardMode>('md');
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [drawColor, setDrawColor] = useState('#1e293b');
  const [drawSize, setDrawSize] = useState(8);
  const [clearDrawSignal, setClearDrawSignal] = useState(0);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [pdfZoom, setPdfZoom] = useState(1);
  const [isDrawPanelOpen, setIsDrawPanelOpen] = useState(false);
  const [isDrawPanelMinimized, setIsDrawPanelMinimized] = useState(false);
  const [isStageMinimized, setIsStageMinimized] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const {
    isSpeaking,
    isMuted,
    ttsStatus,
    ttsDevice,
    preferredDevice,
    ttsError,
    voiceMix,
    speechPulseRef,
    speak,
    stop,
    toggleMute,
    toggleDevice,
    setVoiceMix,
  } = useSpeech();

  const {
    isRecording,
    elapsedSeconds,
    recordingError,
    clearRecordingError,
    startRecording,
    stopRecording,
  } = useScreenRecorder();

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
      }
      if (pdfDocumentRef.current) {
        void pdfDocumentRef.current.cleanup();
      }
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
    };
  }, []);

  const handleModeChange = useCallback((nextMode: WhiteboardMode) => {
    if (nextMode !== 'video' && videoElementRef.current && !videoElementRef.current.paused) {
      videoElementRef.current.pause();
      setIsVideoPlaying(false);
    }
    setWhiteboardMode(nextMode);
  }, []);

  const loadVrmFile = useCallback((file: File) => {
    if (!file.name.toLowerCase().endsWith('.vrm')) {
      return;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setVrmName(file.name);
    setVrmUrl(nextUrl);
  }, []);

  const loadVideoFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('video/') && !file.name.toLowerCase().endsWith('.mp4')) {
        return;
      }
      if (videoElementRef.current) {
        videoElementRef.current.pause();
      }
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      videoUrlRef.current = nextUrl;

      const vid = document.createElement('video');
      vid.src = nextUrl;
      vid.playsInline = true;
      vid.muted = isVideoMuted;
      vid.onended = () => setIsVideoPlaying(false);
      vid.onloadeddata = () => {
        videoElementRef.current = vid;
        setVideoElement(vid);
        vid
          .play()
          .then(() => setIsVideoPlaying(true))
          .catch(() => setIsVideoPlaying(false));
      };
      setWhiteboardMode('video');
    },
    [isVideoMuted]
  );

  const loadPdfFile = useCallback(async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return;
    }
    try {
      const nextDoc = await loadPdfFromFile(file);
      if (pdfDocumentRef.current) {
        void pdfDocumentRef.current.cleanup();
      }
      pdfDocumentRef.current = nextDoc;
      setPdfDocument(nextDoc);
      setPdfPage(1);
      setPdfPageCount(nextDoc.numPages);
      setPdfZoom(1);
      setWhiteboardMode('pdf');
    } catch (err) {
      console.warn('Could not load PDF file:', err);
    }
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadVrmFile(file);
    }
  };

  const handleVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadVideoFile(file);
    }
  };

  const handlePdfFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void loadPdfFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.vrm')) {
      loadVrmFile(file);
    } else if (file.type.startsWith('video/') || file.name.toLowerCase().endsWith('.mp4')) {
      loadVideoFile(file);
    } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      void loadPdfFile(file);
    }
  };

  const handleStatusChange = useCallback((status: 'loading' | 'loaded' | 'fallback') => {
    setAvatarStatus(status);
  }, []);

  const handleToggleEchoMode = useCallback(() => {
    setIsEchoMode((prev) => !prev);
  }, []);

  const handleSlideCountChange = useCallback((count: number) => {
    setSlideCount(count);
    setSlideIndex((prev) => Math.min(prev, Math.max(0, count - 1)));
  }, []);

  const handleSendMessage = async (text: string) => {
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    const isGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening)\b/i.test(
      text.trim()
    );

    setMessages((prev) => [...prev, userMessage]);

    if (isEchoMode) {
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
      setMood(isGreeting ? 'greeting' : 'happy');
      moodTimerRef.current = window.setTimeout(() => {
        setMood('neutral');
      }, 2800);

      speak(text);
      return;
    }

    setIsLoading(true);
    setMood('thinking');

    try {
      const reply = await askAssistant(text);
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: reply,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMessage]);

      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
      setMood(isGreeting ? 'greeting' : 'happy');
      moodTimerRef.current = window.setTimeout(() => {
        setMood('neutral');
      }, 2800);

      speak(reply);
    } catch (err: unknown) {
      setMood('neutral');
      const errorText =
        err instanceof Error ? err.message : 'Unable to reach the chat API.';
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          text: `Sorry, I ran into an error: ${errorText}`,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`app-shell ${isDragging ? 'dragging' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div className="boards-workspace">
        <div className={`stage-area ${isDrawPanelOpen && isStageMinimized ? 'minimized' : ''}`}>
          {isDrawPanelOpen && isStageMinimized && (
            <div className="panel-minimized-rail">
              <button
                type="button"
                className="panel-restore-btn"
                onClick={() => setIsStageMinimized(false)}
                title="Restore classroom whiteboard"
              >
                Whiteboard ▸
              </button>
            </div>
          )}

          <div
            className="stage-content"
            hidden={isDrawPanelOpen && isStageMinimized}
          >
            <div className="top-bar">
              <div className="vrm-status">
                <strong>Model:</strong>{' '}
                {avatarStatus === 'loaded'
                  ? vrmName
                  : avatarStatus === 'loading'
                    ? `Loading ${vrmName}...`
                    : 'Fallback 3D Avatar (drop a .vrm file or place public/character.vrm)'}
              </div>
              <div className="top-bar-actions">
                <button
                  type="button"
                  className="btn-load-vrm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Load .vrm file
                </button>
                {isDrawPanelOpen && (
                  <button
                    type="button"
                    className="btn-minimize-board"
                    onClick={() => {
                      setIsStageMinimized(true);
                      setIsDrawPanelMinimized(false);
                    }}
                    title="Minimise classroom whiteboard"
                    aria-label="Minimise classroom whiteboard"
                  >
                    −
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".vrm"
                onChange={handleFileChange}
                hidden
              />
            </div>

            <SceneCanvas
              vrmUrl={vrmUrl}
              isTalking={isSpeaking}
              isThinking={isLoading}
              mood={mood}
              speechPulseRef={speechPulseRef}
              onLoadStatusChange={handleStatusChange}
              slideIndex={slideIndex}
              onSlideCountChange={handleSlideCountChange}
              cameraMode={cameraMode}
              whiteboardMode={whiteboardMode}
              videoElement={videoElement}
              pdfDocument={pdfDocument}
              pdfPage={pdfPage}
              pdfZoom={pdfZoom}
              drawColor={drawColor}
              drawSize={drawSize}
              clearDrawSignal={clearDrawSignal}
            />

        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/*"
          onChange={handleVideoFileChange}
          hidden
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handlePdfFileChange}
          hidden
        />

        <div className="board-controls" aria-label="Whiteboard controls">
          <div className="board-mode-group" role="group" aria-label="Whiteboard mode">
            <button
              type="button"
              className={`board-ctrl-btn ${whiteboardMode === 'md' ? 'active' : ''}`}
              onClick={() => handleModeChange('md')}
              title="Markdown lesson slides"
            >
              Slides
            </button>
            <button
              type="button"
              className={`board-ctrl-btn ${whiteboardMode === 'pdf' ? 'active' : ''}`}
              onClick={() => handleModeChange('pdf')}
              title="Display a PDF file on the whiteboard"
            >
              PDF
            </button>
            <button
              type="button"
              className={`board-ctrl-btn ${whiteboardMode === 'video' ? 'active' : ''}`}
              onClick={() => handleModeChange('video')}
              title="Play recorded MP4 video on whiteboard"
            >
              Video
            </button>
            <button
              type="button"
              className={`board-ctrl-btn ${whiteboardMode === 'draw' ? 'active' : ''}`}
              onClick={() => handleModeChange('draw')}
              title="Draw freeform on the whiteboard with mouse"
            >
              Draw
            </button>
          </div>

          <span className="board-ctrl-divider" aria-hidden="true" />

          {whiteboardMode === 'md' && (
            <>
              <button
                type="button"
                className="board-ctrl-btn"
                disabled={slideIndex <= 0}
                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                title="Previous 15-line slide"
              >
                ← Prev
              </button>
              <span className="board-slide-indicator">
                {slideIndex + 1} / {slideCount}
              </span>
              <button
                type="button"
                className="board-ctrl-btn"
                disabled={slideIndex >= slideCount - 1}
                onClick={() => setSlideIndex((i) => Math.min(slideCount - 1, i + 1))}
                title="Next 15-line slide"
              >
                Next →
              </button>
            </>
          )}

          {whiteboardMode === 'pdf' && (
            <>
              <button
                type="button"
                className="board-ctrl-btn"
                onClick={() => pdfInputRef.current?.click()}
                title="Choose a .pdf file"
              >
                Load .pdf
              </button>
              {pdfDocument && (
                <>
                  <button
                    type="button"
                    className="board-ctrl-btn"
                    disabled={pdfPage <= 1}
                    onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                    title="Previous PDF page"
                  >
                    ← Prev
                  </button>
                  <span className="board-slide-indicator">
                    {pdfPage} / {pdfPageCount}
                  </span>
                  <button
                    type="button"
                    className="board-ctrl-btn"
                    disabled={pdfPage >= pdfPageCount}
                    onClick={() => setPdfPage((p) => Math.min(pdfPageCount, p + 1))}
                    title="Next PDF page"
                  >
                    Next →
                  </button>
                  <span className="board-ctrl-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className="board-ctrl-btn"
                    disabled={pdfZoom <= 0.5}
                    onClick={() =>
                      setPdfZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                    }
                    title="Zoom out"
                    aria-label="Zoom out"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="board-ctrl-btn"
                    onClick={() => setPdfZoom(1)}
                    title="Reset zoom to 100%"
                  >
                    {Math.round(pdfZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    className="board-ctrl-btn"
                    disabled={pdfZoom >= 3}
                    onClick={() =>
                      setPdfZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
                    }
                    title="Zoom in"
                    aria-label="Zoom in"
                  >
                    +
                  </button>
                </>
              )}
            </>
          )}

          {whiteboardMode === 'video' && (
            <>
              <button
                type="button"
                className="board-ctrl-btn"
                onClick={() => videoInputRef.current?.click()}
                title="Choose an .mp4 video file"
              >
                Load .mp4
              </button>
              <button
                type="button"
                className="board-ctrl-btn"
                disabled={!videoElement}
                onClick={() => {
                  const vid = videoElementRef.current;
                  if (!vid) return;
                  if (vid.paused) {
                    vid
                      .play()
                      .then(() => setIsVideoPlaying(true))
                      .catch(() => {});
                  } else {
                    vid.pause();
                    setIsVideoPlaying(false);
                  }
                }}
              >
                {isVideoPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="board-ctrl-btn"
                disabled={!videoElement}
                onClick={() => {
                  const nextMuted = !isVideoMuted;
                  setIsVideoMuted(nextMuted);
                  if (videoElementRef.current) {
                    videoElementRef.current.muted = nextMuted;
                  }
                }}
              >
                {isVideoMuted ? 'Unmute' : 'Mute'}
              </button>
            </>
          )}

          {whiteboardMode === 'draw' && (
            <>
              {[
                { color: '#1e293b', label: 'Black' },
                { color: '#2563eb', label: 'Blue' },
                { color: '#dc2626', label: 'Red' },
                { color: '#16a34a', label: 'Green' },
                { color: '#f8fafc', label: 'Eraser' },
              ].map((swatch) => (
                <button
                  key={swatch.label}
                  type="button"
                  className={`draw-swatch-btn ${drawColor === swatch.color ? 'active' : ''}`}
                  style={{ backgroundColor: swatch.color }}
                  title={swatch.label}
                  aria-label={swatch.label}
                  onClick={() => {
                    setDrawColor(swatch.color);
                    if (swatch.label === 'Eraser') {
                      setDrawSize(28);
                    } else if (drawSize > 20) {
                      setDrawSize(8);
                    }
                  }}
                />
              ))}
              <select
                aria-label="Brush size"
                className="board-size-select"
                value={drawSize}
                onChange={(e) => setDrawSize(Number(e.target.value))}
              >
                <option value={4}>Thin</option>
                <option value={8}>Med</option>
                <option value={16}>Thick</option>
                <option value={28}>Wide</option>
              </select>
              <button
                type="button"
                className="board-ctrl-btn"
                onClick={() => setClearDrawSignal((n) => n + 1)}
                title="Clear drawing"
              >
                Clear
              </button>
            </>
          )}

          <span className="board-ctrl-divider" aria-hidden="true" />
          <button
            type="button"
            className={`board-ctrl-btn ${cameraMode === 'board' ? 'active' : ''}`}
            onClick={() =>
              setCameraMode((prev) => (prev === 'board' ? 'classroom' : 'board'))
            }
            title="Toggle between classroom view and whiteboard close-up"
          >
            {cameraMode === 'board' ? 'Classroom View' : 'Focus Board'}
          </button>
          <button
            type="button"
            className={`board-ctrl-btn ${isDrawPanelOpen ? 'active' : ''}`}
            onClick={() => {
              if (isDrawPanelOpen) {
                setIsDrawPanelOpen(false);
                setIsDrawPanelMinimized(false);
                setIsStageMinimized(false);
              } else {
                setIsDrawPanelOpen(true);
                setIsDrawPanelMinimized(false);
                setIsStageMinimized(false);
              }
            }}
            title="Show draw board side by side with the whiteboard"
          >
            Draw Panel
          </button>
          <button
            type="button"
            className={`board-ctrl-btn ${isCameraOpen ? 'active' : ''}`}
            onClick={() => setIsCameraOpen((prev) => !prev)}
            title="Toggle camera window in the bottom corner"
          >
            Camera
          </button>
          <button
            type="button"
            className={`board-ctrl-btn ${isRecording ? 'recording' : ''}`}
            onClick={() => {
              if (isRecording) {
                stopRecording();
              } else {
                void startRecording();
              }
            }}
            title={
              isRecording
                ? 'Stop recording and save file'
                : 'Record screen, audio, and camera to a file'
            }
          >
            {isRecording ? (
              <span className="record-btn-content">
                <span className="record-dot" aria-hidden="true" />
                Stop {formatDuration(elapsedSeconds)}
              </span>
            ) : (
              'Record'
            )}
          </button>
        </div>

        {recordingError && (
          <div className="record-error-banner" role="alert">
            <span>{recordingError}</span>
            <button
              type="button"
              className="record-error-close"
              onClick={clearRecordingError}
              aria-label="Dismiss recording error"
            >
              ×
            </button>
          </div>
        )}

        {isDragging && (
          <div className="drop-overlay">
            Drop a .vrm avatar, .mp4 video, or .pdf file to load it
          </div>
        )}
          </div>
        </div>

        {isDrawPanelOpen && (
          <DrawPanel
            isMinimized={isDrawPanelMinimized}
            onMinimize={() => {
              setIsDrawPanelMinimized(true);
              setIsStageMinimized(false);
            }}
            onRestore={() => setIsDrawPanelMinimized(false)}
            onClose={() => {
              setIsDrawPanelOpen(false);
              setIsDrawPanelMinimized(false);
              setIsStageMinimized(false);
            }}
          />
        )}

        {isCameraOpen && (
          <CameraPipWindow onClose={() => setIsCameraOpen(false)} />
        )}
      </div>

      <ChatWidget
        messages={messages}
        isLoading={isLoading}
        isSpeaking={isSpeaking}
        isMuted={isMuted}
        isEchoMode={isEchoMode}
        ttsStatus={ttsStatus}
        ttsDevice={ttsDevice}
        preferredDevice={preferredDevice}
        ttsError={ttsError}
        voiceMix={voiceMix}
        onVoiceMixChange={setVoiceMix}
        onSendMessage={handleSendMessage}
        onStopSpeaking={stop}
        onToggleMute={toggleMute}
        onToggleDevice={toggleDevice}
        onToggleEchoMode={handleToggleEchoMode}
      />
    </div>
  );
}

export default App;
