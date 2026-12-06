import {
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ChatMessage } from '../services/chatApi';
import type { TtsDevice, TtsStatus, VoiceMixEntry } from '../hooks/useSpeech';
import { KOKORO_LANGUAGE_GROUPS, KOKORO_VOICES } from '../constants/kokoroVoices';

interface ChatWidgetProps {
  messages: ChatMessage[];
  isLoading: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isEchoMode: boolean;
  ttsStatus: TtsStatus;
  ttsDevice: TtsDevice | null;
  preferredDevice: TtsDevice;
  ttsError: string | null;
  voiceMix: VoiceMixEntry[];
  onVoiceMixChange: Dispatch<SetStateAction<VoiceMixEntry[]>>;
  onSendMessage: (text: string) => void;
  onStopSpeaking: () => void;
  onToggleMute: () => void;
  onToggleDevice: () => void;
  onToggleEchoMode: () => void;
}

const QUICK_PROMPTS = ['Hi!', 'How is the weather?', 'Who are you?'];

export function ChatWidget({
  messages,
  isLoading,
  isSpeaking,
  isMuted,
  isEchoMode,
  ttsStatus,
  ttsDevice,
  preferredDevice,
  ttsError,
  voiceMix,
  onVoiceMixChange,
  onSendMessage,
  onStopSpeaking,
  onToggleMute,
  onToggleDevice,
  onToggleEchoMode,
}: ChatWidgetProps) {
  const [input, setInput] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!input) {
      el.style.height = '';
      return;
    }
    const targetHeight = Math.min(el.scrollHeight, 240);
    if (targetHeight > el.clientHeight) {
      el.style.height = `${targetHeight}px`;
    }
  }, [input]);

  const submitCurrentInput = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCurrentInput();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCurrentInput();
    }
  };

  const deviceLabel = ttsDevice === 'webgpu' ? 'WebGPU' : ttsDevice === 'wasm' ? 'WASM' : '';
  const suffix = deviceLabel ? ` (${deviceLabel})` : '';

  const statusText = isSpeaking
    ? `Speaking${suffix}...`
    : isLoading
      ? 'Thinking...'
      : ttsStatus === 'loading-model'
        ? 'Loading Kokoro voice...'
        : ttsStatus === 'generating'
          ? `Generating voice${suffix}...`
          : ttsStatus === 'error'
            ? `Voice error: ${ttsError ?? 'Unavailable'}`
            : `Ready${suffix}`;

  if (isCollapsed) {
    return (
      <aside className="chat-widget collapsed" aria-label="Assistant chat (collapsed)">
        <button
          type="button"
          className="chat-expand-btn"
          onClick={() => setIsCollapsed(false)}
          title="Expand chat panel"
          aria-label="Expand chat panel"
        >
          « Chat
        </button>
      </aside>
    );
  }

  return (
    <aside className="chat-widget" aria-label="Assistant chat">
      <header className="chat-header">
        <div>
          <h2>VRM Assistant</h2>
          <span className={`status-badge ${isSpeaking ? 'speaking' : ''}`}>
            {statusText}
          </span>
        </div>
        <div className="chat-header-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsCollapsed(true)}
            title="Collapse chat panel"
            aria-label="Collapse chat panel"
          >
            »
          </button>
          {isSpeaking && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onStopSpeaking}
              title="Stop speaking"
            >
              Stop
            </button>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={onToggleDevice}
            disabled={ttsStatus === 'loading-model' || ttsStatus === 'generating'}
            title="Switch TTS backend between WebGPU (fp32) and WASM (q8)"
          >
            {preferredDevice === 'webgpu' ? 'WebGPU' : 'WASM q8'}
          </button>
          <button
            type="button"
            className={`btn-secondary ${isEchoMode ? 'active' : ''}`}
            aria-pressed={isEchoMode}
            onClick={onToggleEchoMode}
            title={
              isEchoMode
                ? 'Echo mode on: speaks your text directly via Kokoro TTS'
                : 'Echo mode off: routes messages through chat'
            }
          >
            {isEchoMode ? 'Echo On' : 'Echo'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isMuted ? 'Muted' : 'Audio On'}
          </button>
        </div>
      </header>

      <div className="voice-blend-bar">
        <div className="voice-blend-header">
          <span>
            Kokoro Voice Mix
            {(() => {
              const total = voiceMix.reduce((sum, v) => sum + v.percentage, 0);
              return total !== 100 ? ` (Total ${total}% · auto-normalized)` : '';
            })()}
          </span>
          {voiceMix.length < 4 && (
            <button
              type="button"
              className="voice-add-btn"
              onClick={() => {
                onVoiceMixChange((prev) => {
                  const used = new Set(prev.map((v) => v.voice));
                  const nextVoice =
                    KOKORO_VOICES.find((v) => !used.has(v.id))?.id ?? 'ff_siwis';
                  return [
                    ...prev,
                    { id: `voice-${Date.now()}`, voice: nextVoice, percentage: 25 },
                  ];
                });
              }}
              title="Add another language/voice to the mix"
            >
              + Add
            </button>
          )}
        </div>

        <div className="voice-mix-list">
          {(() => {
            const total = voiceMix.reduce((sum, v) => sum + v.percentage, 0);
            return voiceMix.map((entry, idx) => {
              const effectivePct =
                total > 0 ? Math.round((entry.percentage / total) * 100) : idx === 0 ? 100 : 0;
              return (
                <div key={entry.id} className="voice-mix-row">
                  <select
                    aria-label={`Voice ${idx + 1} language and speaker`}
                    className="voice-select"
                    value={entry.voice}
                    onChange={(e) => {
                      const nextVoice = e.target.value;
                      onVoiceMixChange((prev) =>
                        prev.map((item) =>
                          item.id === entry.id ? { ...item, voice: nextVoice } : item
                        )
                      );
                    }}
                  >
                    {KOKORO_LANGUAGE_GROUPS.map((group) => (
                      <optgroup key={group} label={group}>
                        {KOKORO_VOICES.filter((v) => v.language === group).map((voice) => (
                          <option key={voice.id} value={voice.id}>
                            {group} · {voice.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <input
                    aria-label={`Voice ${idx + 1} percentage`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={entry.percentage}
                    onChange={(e) => {
                      const nextPct = parseInt(e.target.value, 10);
                      onVoiceMixChange((prev) =>
                        prev.map((item) =>
                          item.id === entry.id ? { ...item, percentage: nextPct } : item
                        )
                      );
                    }}
                  />

                  <span
                    className="voice-pct"
                    title={
                      total !== 100
                        ? `Slider: ${entry.percentage}% (effective: ${effectivePct}%)`
                        : `${entry.percentage}%`
                    }
                  >
                    {total !== 100 ? `${effectivePct}%` : `${entry.percentage}%`}
                  </span>

                  {voiceMix.length > 1 && (
                    <button
                      type="button"
                      className="voice-remove-btn"
                      aria-label={`Remove voice ${idx + 1}`}
                      title="Remove voice"
                      onClick={() =>
                        onVoiceMixChange((prev) =>
                          prev.filter((item) => item.id !== entry.id)
                        )
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            });
          })()}
        </div>
      </div>

      <div className="chat-messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-bubble ${msg.role}`}>
            <p>{msg.text}</p>
          </div>
        ))}
        {isLoading && (
          <div className="chat-bubble assistant typing">
            <p>Thinking...</p>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      <div className="quick-prompts">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="quick-chip"
            disabled={isLoading}
            onClick={() => onSendMessage(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <textarea
          ref={textareaRef}
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isEchoMode
              ? 'Type text to echo (Shift+Enter for new line)...'
              : 'Ask something (Shift+Enter for new line)...'
          }
          disabled={isLoading}
        />
        <button type="submit" disabled={isLoading || !input.trim()}>
          {isEchoMode ? 'Echo' : 'Send'}
        </button>
      </form>
    </aside>
  );
}
