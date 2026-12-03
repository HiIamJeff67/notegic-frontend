import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import {
  SessionStorage,
  SessionStorageKey,
} from "@packages/lib/storage/sessionStorage";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { usePerformance, useScreen } from "@/hooks";
import GridBackground from "@/components/backgrounds/GridBackground/GridBackground";
import { TerrainGridFloor } from "@/components/backgrounds/TerrainBackground/TerrainGridFloor";
import { TerrainPointCloud } from "@/components/backgrounds/TerrainBackground/TerrainPointCloud";
import {
  type TerrainAlgorithm,
  terrainSeeds,
} from "@/components/backgrounds/TerrainBackground/terrain.data";

const TerrainCamera = ({
  position,
  target,
  rotation,
}: {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  rotation?: readonly [number, number, number];
}) => {
  const camera = useThree(state => state.camera);

  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.up.set(0, 1, 0);
    if (rotation) camera.rotation.set(...rotation);
    else camera.lookAt(...target);
    camera.updateProjectionMatrix();
  }, [camera, position, rotation, target]);

  return null;
};

const TerrainRendererSettings = ({ isDark }: { isDark: boolean }) => {
  const gl = useThree(state => state.gl);

  useEffect(() => {
    gl.setClearColor(isDark ? "#000000" : "#ffffff", 1);
  }, [gl, isDark]);

  return null;
};

export const TerrainBackground = ({
  children,
  isDark,
}: {
  children: ReactNode;
  isDark: boolean;
}) => {
  const { capability, isCapabilityDetected } = usePerformance();
  const { breakpoint } = useScreen();
  const initialBreakpoint = useRef(breakpoint).current;
  const camera = useMemo(() => {
    switch (initialBreakpoint) {
      case "base":
        return {
          position: [30, 104, 80] as const,
          target: [0, -14, -20] as const,
        };
      case "sm":
        return {
          position: [28, 94, 72] as const,
          target: [0, -14, -20] as const,
        };
      case "md":
        return {
          position: [24, 84, 58] as const,
          target: [0, -14, -20] as const,
        };
      default:
        return {
          position: [83.54, 24.783, -95.23] as const,
          rotation: [-2.897, 0.823, 2.961] as const,
          target: [0, 6, -20] as const,
        };
    }
  }, [initialBreakpoint]);
  const [terrain, setTerrain] = useState<{
    pointCount: number;
    pointSize: number;
    seed: number;
    algorithm: TerrainAlgorithm;
  } | null>(null);

  useEffect(() => {
    if (!isCapabilityDetected || capability === "Severely") return;

    let frame = 0;
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;

    const scheduleTerrain = () => {
      let seed = SessionStorage.getItemByKey(SessionStorageKey.terrainSeed);

      if (
        typeof seed !== "number" ||
        !(terrainSeeds as readonly number[]).includes(seed)
      ) {
        seed = terrainSeeds[Math.floor(Math.random() * terrainSeeds.length)];
        SessionStorage.setItem(SessionStorageKey.terrainSeed, seed);
      }

      const settings = {
        Severely: { pointCount: 12_000, pointSize: 0.062 },
        Bad: { pointCount: 24_000, pointSize: 0.052 },
        Normal: { pointCount: 60_000, pointSize: 0.044 },
        Well: { pointCount: 96_000, pointSize: 0.038 },
        Great: { pointCount: 144_000, pointSize: 0.033 },
      }[capability];
      const algorithm: TerrainAlgorithm =
        capability === "Bad" ? "sparse" : "dense";

      setTerrain(
        currentTerrain => currentTerrain ?? { ...settings, algorithm, seed }
      );
    };

    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (typeof window.requestIdleCallback === "function") {
          idleHandle = window.requestIdleCallback(scheduleTerrain, {
            timeout: 1_000,
          });
        } else {
          timeoutHandle = window.setTimeout(scheduleTerrain, 120);
        }
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      if (idleHandle !== undefined) window.cancelIdleCallback(idleHandle);
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
    };
  }, [capability, isCapabilityDetected]);

  if (isCapabilityDetected && capability === "Severely") {
    return (
      <div className="relative min-h-screen w-full">
        <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-dvh w-full overflow-hidden">
          <GridBackground className="h-full w-full" />
        </div>
        <div className="relative z-10">{children}</div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen w-full"
      style={{ backgroundColor: isDark ? "#000000" : "#ffffff" }}
    >
      {terrain && (
        <div className="pointer-events-auto fixed inset-x-0 top-0 z-0 h-dvh w-full overflow-hidden">
          <Canvas
            camera={{
              far: 280,
              fov: 34,
              near: 0.1,
              position: camera.position,
            }}
            className="size-full"
            dpr={1}
            frameloop="always"
            gl={{
              alpha: false,
              antialias: false,
              powerPreference: "high-performance",
            }}
            onCreated={({ gl }) => {
              gl.outputColorSpace = THREE.SRGBColorSpace;
            }}
          >
            <TerrainRendererSettings isDark={isDark} />
            <TerrainCamera
              position={camera.position}
              rotation={camera.rotation}
              target={camera.target}
            />
            <OrbitControls
              autoRotate
              autoRotateSpeed={-1}
              enableDamping={false}
              enableZoom={false}
              makeDefault
              target={camera.target}
            />
            <TerrainGridFloor isDark={isDark} />
            <TerrainPointCloud
              color={isDark ? "#ffffff" : "#111111"}
              pointCount={terrain.pointCount}
              pointSize={terrain.pointSize}
              seed={terrain.seed}
              algorithm={terrain.algorithm}
            />
          </Canvas>
        </div>
      )}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[1] h-dvh w-full"
        style={{
          background: isDark
            ? "radial-gradient(ellipse clamp(260px, 42vw, 620px) clamp(160px, 30vh, 300px) at 50% 48%, rgba(0, 0, 0, 0.64) 0%, rgba(0, 0, 0, 0.42) 36%, rgba(0, 0, 0, 0.16) 72%, transparent 100%)"
            : "radial-gradient(ellipse clamp(260px, 42vw, 620px) clamp(160px, 30vh, 300px) at 50% 48%, rgba(255, 255, 255, 0.64) 0%, rgba(255, 255, 255, 0.42) 36%, rgba(255, 255, 255, 0.16) 72%, transparent 100%)",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
};
