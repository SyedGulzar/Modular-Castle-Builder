import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid, Environment, ContactShadows } from "@react-three/drei";
import { Suspense } from "react";
import type { Dispatch, SetStateAction } from "react";
import CastleGenerator from "./CastleGenerator";
import type { PlacedPiece } from "./generator";

type SceneProps = {
    showGrid: boolean;
    pieces: PlacedPiece[];
    setPieces: Dispatch<SetStateAction<PlacedPiece[]>>;
    activeTab: string;
};

export default function Scene({ showGrid, pieces, setPieces, activeTab }: SceneProps) {
    return (
        <Canvas shadows camera={{ position: [200, 300, 350], fov: 45, near: 0.1, far: 2000 }}>
            <color attach="background" args={["#274e37"]} />

            {/* Environment map for realistic ambient reflections */}
            <Environment preset="city" />

            {/* Primary Sun Light */}
            <directionalLight
                castShadow
                position={[200, 400, 150]}
                intensity={1.8}
                shadow-mapSize={[2048, 2048]}
                shadow-camera-left={-300}
                shadow-camera-right={300}
                shadow-camera-top={300}
                shadow-camera-bottom={-300}
            />

            {/* Soft Fill Light to brighten up dark sides */}
            <directionalLight position={[-150, 100, -100]} intensity={0.5} color="#aaccff" />

            <Suspense fallback={null}>
                <CastleGenerator pieces={pieces} setPieces={setPieces} activeTab={activeTab} />
            </Suspense>

            {/* Ground Contact Shadows for realism */}
            <ContactShadows
                position={[0, -0.5, 0]}
                scale={800}
                resolution={1024}
                far={100}
                blur={2.5}
                opacity={0.8}
                color="#0f1f15"
            />

            {/* Professional Cutting Mat Grid */}
            {showGrid && (
                <Grid
                    position={[0, 0, 0]}
                    args={[1000, 1000]}
                    cellSize={20}
                    cellThickness={0.6}
                    cellColor="#4a785f"
                    sectionSize={100}
                    sectionThickness={1.2}
                    sectionColor="#9ebfac"
                    fadeDistance={1500}
                    fadeStrength={2}
                    infiniteGrid={false}
                />
            )}
            <OrbitControls makeDefault target={[0, 0, 0]} />
        </Canvas>
    );
}
