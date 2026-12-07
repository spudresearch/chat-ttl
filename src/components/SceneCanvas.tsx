import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { VrmAvatar, type VrmAvatarProps } from './VrmAvatar';
import { ClassroomEnvironment, type WhiteboardMode } from './ClassroomEnvironment';
import { type PDFDocumentProxy } from '../utils/pdfLoader';

export type CameraMode = 'classroom' | 'board';

interface SceneCanvasProps extends VrmAvatarProps {
  slideIndex?: number;
  onSlideCountChange?: (count: number) => void;
  cameraMode?: CameraMode;
  whiteboardMode?: WhiteboardMode;
  videoElement?: HTMLVideoElement | null;
  pdfDocument?: PDFDocumentProxy | null;
  pdfPage?: number;
  pdfZoom?: number;
  drawColor?: string;
  drawSize?: number;
  clearDrawSignal?: number;
}

const CAMERA_PRESETS: Record<
  CameraMode,
  { position: [number, number, number]; target: [number, number, number] }
> = {
  classroom: {
    position: [0.5, 1.48, 1.85],
    target: [0.45, 1.32, -1.05],
  },
  board: {
    position: [0, 1.68, 1.15],
    target: [0, 1.68, -2.15],
  },
};

function CameraRig({
  cameraMode,
  controlsEnabled,
}: {
  cameraMode: CameraMode;
  controlsEnabled: boolean;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const animatingRef = useRef(false);
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.classroom.position));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS.classroom.target));

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraMode];
    desiredPos.current.set(...preset.position);
    desiredTarget.current.set(...preset.target);
    animatingRef.current = true;
  }, [cameraMode]);

  useFrame((_, delta) => {
    if (!animatingRef.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 6);
    camera.position.lerp(desiredPos.current, t);
    controlsRef.current.target.lerp(desiredTarget.current, t);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.01 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.01
    ) {
      camera.position.copy(desiredPos.current);
      controlsRef.current.target.copy(desiredTarget.current);
      controlsRef.current.update();
      animatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={controlsEnabled}
      target={CAMERA_PRESETS.classroom.target}
      enablePan={false}
      minDistance={1.1}
      maxDistance={4.5}
      minPolarAngle={Math.PI / 4}
      maxPolarAngle={Math.PI / 1.85}
      minAzimuthAngle={-Math.PI / 2.4}
      maxAzimuthAngle={Math.PI / 2.4}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

export function SceneCanvas({
  slideIndex = 0,
  onSlideCountChange,
  cameraMode = 'classroom',
  whiteboardMode = 'md',
  videoElement = null,
  pdfDocument = null,
  pdfPage = 1,
  pdfZoom = 1,
  drawColor = '#1e293b',
  drawSize = 8,
  clearDrawSignal = 0,
  ...avatarProps
}: SceneCanvasProps) {
  const [isDrawingOnBoard, setIsDrawingOnBoard] = useState(false);

  return (
    <Canvas
      shadows
      camera={{ position: CAMERA_PRESETS.classroom.position, fov: 38, rotation: [0, 0.3, 0] }}
      style={{ width: '100%', height: '100%' }}
    >
      <color attach="background" args={['#e8e2d5']} />

      <hemisphereLight args={['#ffffff', '#d6cfc2', 0.85]} />
      <directionalLight
        position={[2.2, 3.4, 2.5]}
        intensity={1.35}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-3.0, 2.2, 0.8]} intensity={0.55} color="#e0f2fe" />

      <ClassroomEnvironment
        slideIndex={slideIndex}
        onSlideCountChange={onSlideCountChange}
        mode={whiteboardMode}
        videoElement={videoElement}
        pdfDocument={pdfDocument}
        pdfPage={pdfPage}
        pdfZoom={pdfZoom}
        drawColor={drawColor}
        drawSize={drawSize}
        clearDrawSignal={clearDrawSignal}
        onDrawingActiveChange={setIsDrawingOnBoard}
      />
      <group position={[1.55, 0, -1.15]} rotation={[0, -0.8, 0]}>
        <VrmAvatar {...avatarProps} />
      </group>

      <CameraRig cameraMode={cameraMode} controlsEnabled={!isDrawingOnBoard} />
    </Canvas>
  );
}
