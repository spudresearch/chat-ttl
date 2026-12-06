import { type ChangeEvent, type DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { SceneCanvas, type CameraMode } from './components/SceneCanvas';
import { ChatWidget } from './components/ChatWidget';
import { type AvatarMood } from './components/VrmAvatar';
import { useSpeech } from './hooks/useSpeech';
import { askAssistant, type ChatMessage } from './services/chatApi';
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

export function App() {
  const [vrmUrl, setVrmUrl] = useState<string>(DEFAULT_VRM_URL);
  const [vrmName, setVrmName] = useState<string>('character.vrm');
  const [avatarStatus, setAvatarStatus] = useState<'loading' | 'loaded' | 'fallback'>('loading');
  const [isDragging, setIsDragging] = useState(false);

  const objectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [isLoading, setIsLoading] = useState(false);
  const [isEchoMode, setIsEchoMode] = useState(false);
  const [mood, setMood] = useState<AvatarMood>('neutral');
  const moodTimerRef = useRef<number | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideCount, setSlideCount] = useState(1);
  const [cameraMode, setCameraMode] = useState<CameraMode>('classroom');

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

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
    };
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

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadVrmFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadVrmFile(file);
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
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <div className="stage-area">
        <div className="top-bar">
          <div className="vrm-status">
            <strong>Model:</strong>{' '}
            {avatarStatus === 'loaded'
              ? vrmName
              : avatarStatus === 'loading'
                ? `Loading ${vrmName}...`
                : 'Fallback 3D Avatar (drop a .vrm file or place public/character.vrm)'}
          </div>
          <button
            type="button"
            className="btn-load-vrm"
            onClick={() => fileInputRef.current?.click()}
          >
            Load .vrm file
          </button>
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
        />

        <div className="board-controls" aria-label="Whiteboard controls">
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
            Slide {slideIndex + 1} / {slideCount}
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
        </div>

        {isDragging && (
          <div className="drop-overlay">Drop your .vrm character file to load it</div>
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
