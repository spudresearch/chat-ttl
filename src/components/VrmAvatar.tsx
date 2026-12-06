import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

export type AvatarMood = 'neutral' | 'happy' | 'thinking' | 'greeting';

export interface VrmAvatarProps {
  vrmUrl: string;
  isTalking: boolean;
  isThinking?: boolean;
  mood?: AvatarMood;
  speechPulseRef: React.MutableRefObject<number>;
  onLoadStatusChange?: (status: 'loading' | 'loaded' | 'fallback', errorMessage?: string) => void;
}

const VOWEL_EXPRESSIONS = ['aa', 'ih', 'ou', 'ee', 'oh'] as const;

/**
 * Simple stylized 3D fallback character shown when no .vrm file is loaded yet.
 */
function FallbackAvatar({
  isTalking,
  isThinking,
  speechPulseRef,
}: {
  isTalking: boolean;
  isThinking: boolean;
  speechPulseRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const blinkTimerRef = useRef(0);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    speechPulseRef.current = Math.max(0, speechPulseRef.current - delta * 3.5);

    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(t * 1.6) * 0.015;
    }

    if (headRef.current) {
      if (isTalking) {
        headRef.current.rotation.x = Math.sin(t * 5.2) * 0.06;
        headRef.current.rotation.y = Math.sin(t * 2.4) * 0.08 + state.pointer.x * 0.15;
        headRef.current.rotation.z = Math.cos(t * 3.1) * 0.03;
      } else if (isThinking) {
        headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, -0.08, 0.1);
        headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, 0.12, 0.1);
        headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, 0.1, 0.1);
      } else {
        headRef.current.rotation.x = THREE.MathUtils.lerp(
          headRef.current.rotation.x,
          Math.sin(t * 0.8) * 0.02 - state.pointer.y * 0.12,
          0.1
        );
        headRef.current.rotation.y = THREE.MathUtils.lerp(
          headRef.current.rotation.y,
          Math.sin(t * 0.5) * 0.04 + state.pointer.x * 0.2,
          0.1
        );
        headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, 0, 0.1);
      }
    }

    if (mouthRef.current) {
      const talkOpen = isTalking
        ? 0.25 + Math.abs(Math.sin(t * 14)) * 0.65 + speechPulseRef.current * 0.4
        : 0.08;
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, talkOpen, 0.35);
    }

    blinkTimerRef.current += delta;
    const blinkCycle = blinkTimerRef.current % 3.5;
    const eyeScaleY = blinkCycle > 3.35 ? 0.1 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = eyeScaleY;
      rightEyeRef.current.scale.y = eyeScaleY;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      <mesh position={[0, 0.95, 0]} castShadow>
        <capsuleGeometry args={[0.22, 0.42, 12, 24]} />
        <meshStandardMaterial color="#4f6ef7" roughness={0.4} metalness={0.1} />
      </mesh>

      <group ref={headRef} position={[0, 1.48, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.2, 32, 32]} />
          <meshStandardMaterial color="#e8eefc" roughness={0.3} />
        </mesh>

        <mesh ref={leftEyeRef} position={[-0.07, 0.03, 0.175]}>
          <sphereGeometry args={[0.026, 16, 16]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh ref={rightEyeRef} position={[0.07, 0.03, 0.175]}>
          <sphereGeometry args={[0.026, 16, 16]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>

        <mesh ref={mouthRef} position={[0, -0.06, 0.18]}>
          <boxGeometry args={[0.09, 0.045, 0.02]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      </group>
    </group>
  );
}

export function VrmAvatar({
  vrmUrl,
  isTalking,
  isThinking = false,
  mood = 'neutral',
  speechPulseRef,
  onLoadStatusChange,
}: VrmAvatarProps) {
  const [vrm, setVrm] = useState<VRM | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const useFallback = failedUrl === vrmUrl;
  const blinkTimerRef = useRef(0);
  const { scene } = useThree();

  // Persistent lookAt target in the Three.js scene for eye tracking
  const lookAtTargetRef = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    const target = new THREE.Object3D();
    target.position.set(0, 1.45, 10.0);
    lookAtTargetRef.current = target;
    scene.add(target);
    return () => {
      scene.remove(target);
      lookAtTargetRef.current = null;
    };
  }, [scene]);

  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    onLoadStatusChange?.('loading');

    loader.load(
      vrmUrl,
      (gltf) => {
        if (cancelled) return;
        const loadedVrm = gltf.userData.vrm as VRM | undefined;
        if (!loadedVrm) {
          setFailedUrl(vrmUrl);
          onLoadStatusChange?.('fallback', 'File did not contain VRM data.');
          return;
        }

        // Ensure VRM 0.x models face +Z toward the camera
        VRMUtils.rotateVRM0(loadedVrm);

        // Attach eye lookAt target
        if (loadedVrm.lookAt && lookAtTargetRef.current) {
          loadedVrm.lookAt.target = lookAtTargetRef.current;
        }

        // Relax arms from T-pose into a natural standing posture
        const leftUpperArm = loadedVrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rightUpperArm = loadedVrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        const leftLowerArm = loadedVrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
        const rightLowerArm = loadedVrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
        if (leftUpperArm) leftUpperArm.rotation.z = 1.15;
        if (rightUpperArm) rightUpperArm.rotation.z = -1.15;
        if (leftLowerArm) leftLowerArm.rotation.z = 0.15;
        if (rightLowerArm) rightLowerArm.rotation.z = -0.15;

        setVrm((prev) => {
          if (prev) {
            VRMUtils.deepDispose(prev.scene);
          }
          return loadedVrm;
        });
        setFailedUrl(null);
        onLoadStatusChange?.('loaded');
      },
      undefined,
      () => {
        if (cancelled) return;
        setVrm((prev) => {
          if (prev) {
            VRMUtils.deepDispose(prev.scene);
          }
          return null;
        });
        setFailedUrl(vrmUrl);
        onLoadStatusChange?.('fallback', `No VRM found at ${vrmUrl}. Showing fallback avatar.`);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [vrmUrl, onLoadStatusChange]);

  useEffect(() => {
    return () => {
      if (vrm) {
        VRMUtils.deepDispose(vrm.scene);
      }
    };
  }, [vrm]);

  useFrame((state, delta) => {
    if (!vrm) return;

    const t = state.clock.elapsedTime;
    speechPulseRef.current = Math.max(0, speechPulseRef.current - delta * 3.5);

    // 1. Eye LookAt tracking (follows mouse pointer, or gazes slightly up-right when thinking)
    const lookAtTarget = lookAtTargetRef.current;
    if (lookAtTarget) {
      const targetX = isThinking ? 0.55 : state.pointer.x * 1.1;
      const targetY = isThinking ? 1.75 : 1.42 + state.pointer.y * 0.55;
      lookAtTarget.position.x = THREE.MathUtils.lerp(lookAtTarget.position.x, targetX, 0.12);
      lookAtTarget.position.y = THREE.MathUtils.lerp(lookAtTarget.position.y, targetY, 0.12);
    }

    // 2. Natural blinking
    blinkTimerRef.current += delta;
    const blinkCycle = blinkTimerRef.current % 4.0;
    const blinkValue = blinkCycle > 3.84 ? Math.sin(((blinkCycle - 3.84) / 0.16) * Math.PI) : 0;
    vrm.expressionManager?.setValue('blink', blinkValue);

    // 3. Mood facial expressions (happy, relaxed, surprised)
    if (vrm.expressionManager) {
      const targetHappy =
        mood === 'happy' || mood === 'greeting' ? 0.45 : isTalking ? 0.2 : 0;
      const targetRelaxed = !isTalking && !isThinking && mood === 'neutral' ? 0.12 : 0;
      const targetSurprised = isThinking ? 0.12 : 0;

      const curHappy = vrm.expressionManager.getValue('happy') ?? 0;
      const curRelaxed = vrm.expressionManager.getValue('relaxed') ?? 0;
      const curSurprised = vrm.expressionManager.getValue('surprised') ?? 0;

      vrm.expressionManager.setValue('happy', THREE.MathUtils.lerp(curHappy, targetHappy, 0.1));
      vrm.expressionManager.setValue('relaxed', THREE.MathUtils.lerp(curRelaxed, targetRelaxed, 0.1));
      vrm.expressionManager.setValue(
        'surprised',
        THREE.MathUtils.lerp(curSurprised, targetSurprised, 0.1)
      );

      // 4. Lip-sync mouth expressions while talking
      if (isTalking) {
        const activeIdx = Math.floor(t * 7) % VOWEL_EXPRESSIONS.length;
        const amplitude = Math.min(
          1,
          0.3 + Math.abs(Math.sin(t * 13)) * 0.4 + speechPulseRef.current * 0.45
        );

        VOWEL_EXPRESSIONS.forEach((expr, idx) => {
          const target = idx === activeIdx ? amplitude : 0;
          const current = vrm.expressionManager?.getValue(expr) ?? 0;
          vrm.expressionManager?.setValue(expr, THREE.MathUtils.lerp(current, target, 0.45));
        });
      } else {
        VOWEL_EXPRESSIONS.forEach((expr) => {
          const current = vrm.expressionManager?.getValue(expr) ?? 0;
          if (current > 0.005) {
            vrm.expressionManager?.setValue(expr, THREE.MathUtils.lerp(current, 0, 0.25));
          } else if (current !== 0) {
            vrm.expressionManager?.setValue(expr, 0);
          }
        });
      }
    }

    // 5. Procedural humanoid bone movements
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips');
    const spine = vrm.humanoid?.getNormalizedBoneNode('spine');
    const chest = vrm.humanoid?.getNormalizedBoneNode('chest');
    const head = vrm.humanoid?.getNormalizedBoneNode('head');
    const leftUpperArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
    const rightUpperArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
    const leftLowerArm = vrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
    const rightLowerArm = vrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
    const leftHand = vrm.humanoid?.getNormalizedBoneNode('leftHand');
    const rightHand = vrm.humanoid?.getNormalizedBoneNode('rightHand');

    // Subtle idle hip weight shift
    if (hips) {
      hips.rotation.y = Math.sin(t * 0.55) * 0.035;
    }

    // Breathing + slight talking lean
    if (chest) {
      const targetChestX = Math.sin(t * 1.4) * 0.018 + (isTalking ? 0.025 : 0);
      chest.rotation.x = THREE.MathUtils.lerp(chest.rotation.x, targetChestX, 0.08);
    }

    if (spine) {
      const targetSpineY = isTalking ? Math.sin(t * 1.5) * 0.03 : 0;
      spine.rotation.y = THREE.MathUtils.lerp(spine.rotation.y, targetSpineY, 0.08);
    }

    // Head: follows pointer gently when idle, tilts when thinking, nods when talking
    if (head) {
      if (isThinking) {
        head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.07, 0.08);
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, 0.14, 0.08);
        head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, 0.1, 0.08);
      } else if (isTalking) {
        const pulseBoost = speechPulseRef.current * 0.05;
        head.rotation.x = THREE.MathUtils.lerp(
          head.rotation.x,
          Math.sin(t * 4.5) * 0.055 + pulseBoost,
          0.15
        );
        head.rotation.y = THREE.MathUtils.lerp(
          head.rotation.y,
          Math.sin(t * 2.1) * 0.07 + state.pointer.x * 0.1,
          0.15
        );
        head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, Math.cos(t * 2.8) * 0.04, 0.15);
      } else {
        head.rotation.x = THREE.MathUtils.lerp(
          head.rotation.x,
          Math.sin(t * 0.7) * 0.02 - state.pointer.y * 0.08,
          0.08
        );
        head.rotation.y = THREE.MathUtils.lerp(
          head.rotation.y,
          Math.sin(t * 0.45) * 0.04 + state.pointer.x * 0.14,
          0.08
        );
        head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, 0, 0.08);
      }
    }

    // Arms & Hands: greeting wave, thinking pose, talking gestures, or relaxed idle
    if (leftUpperArm && rightUpperArm && leftLowerArm && rightLowerArm) {
      if (mood === 'greeting') {
        // Right arm raised in a friendly wave (positive Z raises the right arm/forearm upward)
        rightUpperArm.rotation.z = THREE.MathUtils.lerp(rightUpperArm.rotation.z, 0.25, 0.12);
        rightUpperArm.rotation.x = THREE.MathUtils.lerp(rightUpperArm.rotation.x, -0.35, 0.12);
        rightLowerArm.rotation.z = THREE.MathUtils.lerp(
          rightLowerArm.rotation.z,
          1.45 + Math.sin(t * 8) * 0.28,
          0.18
        );
        if (rightHand) {
          rightHand.rotation.z = Math.sin(t * 8) * 0.2;
        }
        leftUpperArm.rotation.z = THREE.MathUtils.lerp(leftUpperArm.rotation.z, 1.15, 0.08);
        leftUpperArm.rotation.x = THREE.MathUtils.lerp(leftUpperArm.rotation.x, 0, 0.08);
        leftLowerArm.rotation.z = THREE.MathUtils.lerp(leftLowerArm.rotation.z, 0.15, 0.08);
      } else if (isThinking) {
        // Thoughtful pose: right forearm slightly raised
        rightUpperArm.rotation.z = THREE.MathUtils.lerp(rightUpperArm.rotation.z, -0.95, 0.08);
        rightUpperArm.rotation.x = THREE.MathUtils.lerp(rightUpperArm.rotation.x, -0.3, 0.08);
        rightLowerArm.rotation.z = THREE.MathUtils.lerp(rightLowerArm.rotation.z, -0.85, 0.08);
        leftUpperArm.rotation.z = THREE.MathUtils.lerp(leftUpperArm.rotation.z, 1.15, 0.08);
        leftLowerArm.rotation.z = THREE.MathUtils.lerp(leftLowerArm.rotation.z, 0.25, 0.08);
      } else if (isTalking) {
        // Expressive talking gestures
        const gesture = speechPulseRef.current * 0.12;
        leftUpperArm.rotation.z = THREE.MathUtils.lerp(
          leftUpperArm.rotation.z,
          1.05 + Math.sin(t * 3.2) * 0.08 + gesture,
          0.1
        );
        leftUpperArm.rotation.x = THREE.MathUtils.lerp(
          leftUpperArm.rotation.x,
          -0.12 + Math.cos(t * 2.5) * 0.06,
          0.1
        );
        leftLowerArm.rotation.z = THREE.MathUtils.lerp(
          leftLowerArm.rotation.z,
          0.4 + Math.sin(t * 4.0) * 0.15,
          0.12
        );

        rightUpperArm.rotation.z = THREE.MathUtils.lerp(
          rightUpperArm.rotation.z,
          -1.05 - Math.cos(t * 3.0) * 0.08 - gesture,
          0.1
        );
        rightUpperArm.rotation.x = THREE.MathUtils.lerp(
          rightUpperArm.rotation.x,
          -0.12 + Math.sin(t * 2.3) * 0.06,
          0.1
        );
        rightLowerArm.rotation.z = THREE.MathUtils.lerp(
          rightLowerArm.rotation.z,
          -0.4 - Math.cos(t * 3.8) * 0.15,
          0.12
        );

        if (leftHand && rightHand) {
          leftHand.rotation.x = Math.sin(t * 4.2) * 0.12;
          rightHand.rotation.x = Math.cos(t * 3.9) * 0.12;
        }
      } else {
        // Relaxed idle pose
        leftUpperArm.rotation.z = THREE.MathUtils.lerp(leftUpperArm.rotation.z, 1.15, 0.08);
        leftUpperArm.rotation.x = THREE.MathUtils.lerp(leftUpperArm.rotation.x, 0, 0.08);
        leftLowerArm.rotation.z = THREE.MathUtils.lerp(leftLowerArm.rotation.z, 0.15, 0.08);

        rightUpperArm.rotation.z = THREE.MathUtils.lerp(rightUpperArm.rotation.z, -1.15, 0.08);
        rightUpperArm.rotation.x = THREE.MathUtils.lerp(rightUpperArm.rotation.x, 0, 0.08);
        rightLowerArm.rotation.z = THREE.MathUtils.lerp(rightLowerArm.rotation.z, -0.15, 0.08);

        if (leftHand && rightHand) {
          leftHand.rotation.x = THREE.MathUtils.lerp(leftHand.rotation.x, 0, 0.1);
          rightHand.rotation.x = THREE.MathUtils.lerp(rightHand.rotation.x, 0, 0.1);
          rightHand.rotation.z = THREE.MathUtils.lerp(rightHand.rotation.z, 0, 0.1);
        }
      }
    }

    vrm.update(delta);
  });

  if (useFallback) {
    return (
      <FallbackAvatar
        isTalking={isTalking}
        isThinking={isThinking}
        speechPulseRef={speechPulseRef}
      />
    );
  }

  if (!vrm) {
    return null;
  }

  return <primitive object={vrm.scene} />;
}
