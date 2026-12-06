import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  buildWhiteboardSlides,
  parseLessonMarkdown,
  type WhiteboardContent,
  type WhiteboardSlide,
} from '../utils/whiteboardMarkdown';

const DEFAULT_WHITEBOARD_CONTENT: WhiteboardContent = {
  title: 'Welcome to Class!',
  noteTitle: 'Notes',
  diagram: 'curve',
  blocks: [
    { text: '• Ask questions anytime', kind: 'bullet', indent: 0 },
    { text: '• Interactive 3D Tutor', kind: 'bullet', indent: 0 },
  ],
  images: [],
};

function drawWhiteboardSlide(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  content: WhiteboardContent,
  slide: WhiteboardSlide,
  slideIndex: number,
  totalSlides: number,
  loadedImages: Map<string, HTMLImageElement>
): void {
  // 1. Glossy whiteboard surface
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle dot grid
  ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  for (let x = 48; x < width; x += 48) {
    for (let y = 48; y < height; y += 48) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  // 3. Header + dynamic underline
  const padX = 72;
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(content.title, padX, 108, width - padX * 2);

  const titleWidth = Math.min(ctx.measureText(content.title).width, width - padX * 2);
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(padX, 128);
  ctx.lineTo(padX + titleWidth, 128);
  ctx.stroke();

  const hasImages = content.images.length > 0;
  const contentWidth = width - padX * 2;
  const gap = 48;
  const textAreaWidth = hasImages
    ? Math.round((contentWidth - gap) * 0.6)
    : contentWidth;
  const imageAreaX = padX + textAreaWidth + gap;
  const imageAreaWidth = contentWidth - textAreaWidth - gap;

  // 4. Left 60% (or 100% if no images): up to 15 lines of text/code
  const bodyTop = 188;
  const lineHeight = 50;

  slide.lines.forEach((line, i) => {
    const y = bodyTop + i * lineHeight;
    const x = padX + line.indent * 32;

    if (line.kind === 'code') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(padX, y - 34, textAreaWidth, lineHeight - 4);
      ctx.fillStyle = '#0f172a';
      ctx.font = '26px "Cascadia Code", "Fira Code", Consolas, monospace';
      ctx.fillText(line.text, x + 14, y, textAreaWidth - 28);
    } else if (line.kind === 'heading') {
      ctx.fillStyle = '#1e40af';
      ctx.font = 'bold 38px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(line.text, x, y, textAreaWidth - line.indent * 32);
    } else if (line.kind === 'quote') {
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(x, y - 30, 6, 36);
      ctx.fillStyle = '#475569';
      ctx.font = 'italic 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(line.text, x + 18, y, textAreaWidth - line.indent * 32 - 18);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.font = '30px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(line.text, x, y, textAreaWidth - line.indent * 32);
    }
  });

  // 5. Right 40%: Image panel (only when markdown contains images)
  if (hasImages) {
    const activeImage =
      slide.imageIndex !== undefined
        ? content.images[slide.imageIndex]
        : content.images[0];

    const panelY = 160;
    const panelH = height - panelY - 84;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.fillRect(imageAreaX, panelY, imageAreaWidth, panelH);
    ctx.strokeRect(imageAreaX, panelY, imageAreaWidth, panelH);

    if (activeImage) {
      const imgEl = loadedImages.get(activeImage.src);
      const captionH = 56;
      const innerPad = 20;
      const availW = imageAreaWidth - innerPad * 2;
      const availH = panelH - captionH - innerPad * 2;

      if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
        const scale = Math.min(availW / imgEl.naturalWidth, availH / imgEl.naturalHeight);
        const drawW = imgEl.naturalWidth * scale;
        const drawH = imgEl.naturalHeight * scale;
        const drawX = imageAreaX + (imageAreaWidth - drawW) / 2;
        const drawY = panelY + innerPad + (availH - drawH) / 2;
        ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = '26px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Loading image...', imageAreaX + 28, panelY + panelH / 2);
      }

      if (activeImage.alt) {
        ctx.fillStyle = '#475569';
        ctx.font = '24px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          activeImage.alt,
          imageAreaX + innerPad,
          panelY + panelH - 22,
          imageAreaWidth - innerPad * 2
        );
      }
    }
  }

  // 6. Slide counter footer
  ctx.fillStyle = '#64748b';
  ctx.font = '24px "Segoe UI", system-ui, sans-serif';
  const footerText = `Slide ${slideIndex + 1} / ${totalSlides}`;
  const footerWidth = ctx.measureText(footerText).width;
  ctx.fillText(footerText, width - padX - footerWidth, height - 32);
}

export interface ClassroomEnvironmentProps {
  /** Path to the markdown file in the public folder. Defaults to '/whiteboard.md'. */
  whiteboardUrl?: string;
  /** Controlled 0-based slide index for the 15-line whiteboard pages. */
  slideIndex?: number;
  /** Called whenever the parsed number of 15-line slides changes. */
  onSlideCountChange?: (count: number) => void;
}

/**
 * 3D Classroom environment with a large whiteboard, windows, teacher's desk,
 * bookshelf, and wall clock.
 */
export function ClassroomEnvironment({
  whiteboardUrl = '/whiteboard.md',
  slideIndex = 0,
  onSlideCountChange,
}: ClassroomEnvironmentProps = {}) {
  const [content, setContent] = useState<WhiteboardContent>(DEFAULT_WHITEBOARD_CONTENT);
  const [imageLoadVersion, setImageLoadVersion] = useState(0);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());

  useEffect(() => {
    let cancelled = false;
    fetch(whiteboardUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load whiteboard markdown (${res.status})`);
        }
        return res.text();
      })
      .then((md) => {
        if (!cancelled) {
          setContent(parseLessonMarkdown(md));
        }
      })
      .catch((err) => {
        console.warn('Could not load whiteboard markdown:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [whiteboardUrl]);

  // Preload any images referenced in the markdown
  useEffect(() => {
    let cancelled = false;
    for (const img of content.images) {
      if (loadedImagesRef.current.has(img.src)) continue;
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => {
        if (!cancelled) {
          loadedImagesRef.current.set(img.src, el);
          setImageLoadVersion((v) => v + 1);
        }
      };
      el.onerror = () => {
        console.warn('Failed to load whiteboard image:', img.src);
      };
      el.src = img.src;
    }
    return () => {
      cancelled = true;
    };
  }, [content.images]);

  const { canvas, ctx } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 1024;
    const context = c.getContext('2d');
    return { canvas: c, ctx: context };
  }, []);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);

  const slides = useMemo(() => {
    if (!ctx) return [{ lines: [] }];
    const contentWidth = canvas.width - 144;
    const textAreaWidth =
      content.images.length > 0 ? Math.round((contentWidth - 48) * 0.6) : contentWidth;
    return buildWhiteboardSlides(ctx, content, textAreaWidth);
  }, [ctx, canvas.width, content]);

  useEffect(() => {
    onSlideCountChange?.(slides.length);
  }, [slides.length, onSlideCountChange]);

  useEffect(() => {
    if (!ctx) return;
    const safeIndex = Math.max(0, Math.min(slideIndex, slides.length - 1));
    drawWhiteboardSlide(
      ctx,
      canvas.width,
      canvas.height,
      content,
      slides[safeIndex],
      safeIndex,
      slides.length,
      loadedImagesRef.current
    );
    if (textureRef.current) {
      textureRef.current.needsUpdate = true;
    }
  }, [ctx, canvas, content, slides, slideIndex, imageLoadVersion]);

  return (
    <group>
      {/* Warm wooden classroom floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.2]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#d4b48c" roughness={0.65} metalness={0.05} />
      </mesh>

      {/* Back wall (behind avatar) */}
      <mesh position={[0, 1.9, -2.2]} receiveShadow>
        <planeGeometry args={[10, 3.8]} />
        <meshStandardMaterial color="#efeae1" roughness={0.9} />
      </mesh>

      {/* Lower wainscot / dado panel on back wall */}
      <mesh position={[0, 0.45, -2.185]} receiveShadow>
        <boxGeometry args={[10, 0.9, 0.03]} />
        <meshStandardMaterial color="#d9d2c5" roughness={0.85} />
      </mesh>

      {/* Baseboard trim on back wall */}
      <mesh position={[0, 0.06, -2.16]}>
        <boxGeometry args={[10, 0.12, 0.04]} />
        <meshStandardMaterial color="#8c6d4f" roughness={0.7} />
      </mesh>

      {/* Left wall */}
      <mesh position={[-4.8, 1.9, 1.2]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[10, 3.8]} />
        <meshStandardMaterial color="#e8e2d5" roughness={0.9} />
      </mesh>

      {/* Right wall */}
      <mesh position={[4.8, 1.9, 1.2]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[10, 3.8]} />
        <meshStandardMaterial color="#e8e2d5" roughness={0.9} />
      </mesh>

      {/* Ceiling */}
      <mesh position={[0, 3.8, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.95} />
      </mesh>

      {/* Ceiling LED light panels */}
      {[-1.6, 1.6].map((x) => (
        <mesh key={x} position={[x, 3.78, -0.4]}>
          <boxGeometry args={[1.4, 0.04, 0.6]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#f8fafc"
            emissiveIntensity={0.8}
          />
        </mesh>
      ))}

      {/* === BIG WHITEBOARD === */}
      <group position={[0, 1.68, -2.15]}>
        {/* Whiteboard writing surface */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[3.6, 1.55, 0.03]} />
          <meshStandardMaterial roughness={0.22} metalness={0.04}>
            <canvasTexture
              ref={textureRef}
              attach="map"
              args={[canvas]}
              colorSpace={THREE.SRGBColorSpace}
              anisotropy={8}
            />
          </meshStandardMaterial>
        </mesh>

        {/* Aluminum frame: top, bottom, left, right */}
        <mesh position={[0, 0.79, 0.01]}>
          <boxGeometry args={[3.68, 0.05, 0.05]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.79, 0.01]}>
          <boxGeometry args={[3.68, 0.05, 0.05]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[-1.815, 0, 0.01]}>
          <boxGeometry args={[0.05, 1.62, 0.05]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[1.815, 0, 0.01]}>
          <boxGeometry args={[0.05, 1.62, 0.05]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
        </mesh>

        {/* Marker tray */}
        <mesh position={[0, -0.82, 0.06]} castShadow>
          <boxGeometry args={[1.4, 0.03, 0.1]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
        </mesh>

        {/* Dry-erase markers on tray */}
        <mesh position={[-0.35, -0.79, 0.07]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.13, 12]} />
          <meshStandardMaterial color="#2563eb" roughness={0.4} />
        </mesh>
        <mesh position={[-0.15, -0.79, 0.07]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.13, 12]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
        <mesh position={[0.05, -0.79, 0.07]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.13, 12]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} />
        </mesh>

        {/* Whiteboard eraser */}
        <mesh position={[0.38, -0.78, 0.065]} castShadow>
          <boxGeometry args={[0.14, 0.04, 0.055]} />
          <meshStandardMaterial color="#334155" roughness={0.7} />
        </mesh>
      </group>

      {/* Wall clock above the whiteboard */}
      <group position={[0, 2.82, -2.16]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.18, 0.18, 0.04, 32]} />
          <meshStandardMaterial color="#334155" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.155, 0.155, 0.005, 32]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        {/* Clock hands */}
        <mesh position={[0, 0.04, 0.028]}>
          <boxGeometry args={[0.012, 0.08, 0.005]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.045, 0, 0.028]}>
          <boxGeometry args={[0.09, 0.01, 0.005]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>

      {/* Sunlight windows on the left wall */}
      {[-0.6, 1.3].map((zPos) => (
        <group key={zPos} position={[-4.76, 1.85, zPos]} rotation={[0, Math.PI / 2, 0]}>
          <mesh>
            <planeGeometry args={[1.4, 1.5]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#bae6fd"
              emissiveIntensity={0.65}
            />
          </mesh>
          {/* Window frame */}
          <mesh position={[0, 0.76, 0.02]}>
            <boxGeometry args={[1.48, 0.06, 0.06]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.76, 0.02]}>
            <boxGeometry args={[1.48, 0.06, 0.06]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <boxGeometry args={[0.04, 1.48, 0.04]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <boxGeometry args={[1.42, 0.04, 0.04]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Bookshelf on the right back corner */}
      <group position={[2.6, 0, -1.85]}>
        {/* Frame */}
        <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.0, 1.7, 0.35]} />
          <meshStandardMaterial color="#a47548" roughness={0.75} />
        </mesh>
        {/* Shelf recesses & colorful books */}
        {[0.45, 0.95, 1.4].map((sy, sIdx) => (
          <group key={sy} position={[0, sy, 0.04]}>
            <mesh position={[0, 0, 0.02]}>
              <boxGeometry args={[0.88, 0.36, 0.28]} />
              <meshStandardMaterial color="#6e4b2a" roughness={0.85} />
            </mesh>
            {[-0.32, -0.22, -0.12, 0.05, 0.15, 0.28].map((bx, bIdx) => (
              <mesh
                key={bx}
                position={[bx, -0.05, 0.06]}
                castShadow
              >
                <boxGeometry args={[0.06, 0.22 + ((bIdx + sIdx) % 3) * 0.02, 0.18]} />
                <meshStandardMaterial
                  color={['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'][(bIdx + sIdx) % 6]}
                  roughness={0.6}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
