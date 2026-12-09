import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface DrawPanelProps {
  isMinimized: boolean;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
}

const CANVAS_WIDTH = 1600;
const CANVAS_HEIGHT = 1000;
const BOARD_BG = '#f8fafc';

const SWATCHES = [
  { color: '#1e293b', label: 'Black' },
  { color: '#2563eb', label: 'Blue' },
  { color: '#dc2626', label: 'Red' },
  { color: '#16a34a', label: 'Green' },
  { color: '#ea580c', label: 'Orange' },
  { color: BOARD_BG, label: 'Eraser' },
];

export function DrawPanel({
  isMinimized,
  onMinimize,
  onRestore,
  onClose,
}: DrawPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [drawColor, setDrawColor] = useState('#1e293b');
  const [drawSize, setDrawSize] = useState(6);

  const fillBackground = useCallback((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = BOARD_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fillBackground(canvas);
  }, [fillBackground]);

  const getCanvasPoint = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const pt = getCanvasPoint(e);
    if (!canvas || !ctx || !pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.fillStyle = drawColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, drawSize / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !pt || !prev) return;

    ctx.strokeStyle = drawColor;
    ctx.lineWidth = drawSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fillBackground(canvas);
  };

  return (
    <section
      className={`draw-panel ${isMinimized ? 'minimized' : ''}`}
      aria-label="Side-by-side draw board"
    >
      {isMinimized && (
        <div className="panel-minimized-rail">
          <button
            type="button"
            className="panel-restore-btn"
            onClick={onRestore}
            title="Restore draw board"
          >
            ◂ Draw Board
          </button>
          <button
            type="button"
            className="panel-rail-close-btn"
            onClick={onClose}
            title="Close draw board"
            aria-label="Close draw board"
          >
            ×
          </button>
        </div>
      )}

      <div className="draw-panel-body" hidden={isMinimized}>
        <div className="draw-panel-header">
          <div className="draw-panel-title">Draw Board</div>
          <div className="draw-panel-tools">
            {SWATCHES.map((swatch) => (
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
                    setDrawSize(6);
                  }
                }}
              />
            ))}
            <select
              aria-label="Draw board brush size"
              className="board-size-select"
              value={drawSize}
              onChange={(e) => setDrawSize(Number(e.target.value))}
            >
              <option value={3}>Thin</option>
              <option value={6}>Med</option>
              <option value={14}>Thick</option>
              <option value={28}>Wide</option>
            </select>
            <button
              type="button"
              className="board-ctrl-btn"
              onClick={handleClear}
              title="Clear draw board"
            >
              Clear
            </button>
          </div>
          <div className="draw-panel-window-actions">
            <button
              type="button"
              className="board-ctrl-btn"
              onClick={onMinimize}
              title="Minimise draw board"
              aria-label="Minimise draw board"
            >
              −
            </button>
            <button
              type="button"
              className="board-ctrl-btn"
              onClick={onClose}
              title="Close draw board"
              aria-label="Close draw board"
            >
              ×
            </button>
          </div>
        </div>

        <div className="draw-panel-canvas-wrap">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="draw-panel-canvas"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
            onPointerLeave={stopDrawing}
          />
        </div>
      </div>
    </section>
  );
}
