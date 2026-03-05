import { useEffect, useState, useMemo, useRef } from "react";
import { CASTLE_PIECES, GRID_UNIT } from "./castleRules";
import { useGLTF } from "@react-three/drei";
import { SkeletonUtils, STLExporter } from "three-stdlib";
import { generateRandomCastle } from "./generator";
import type { PlacedPiece, GenerationConfig } from "./generator";
import { DEFAULT_CONFIG } from "./generator";
import { getMaterialKey, getMaterials } from "./materials";
import { CASTLE_PRESETS, loadPresetPieces } from "./presets";
import type { CastlePreset } from "./presets";

// Pre-load all assets so they are ready
Object.values(CASTLE_PIECES).forEach((piece) => {
    useGLTF.preload(`/models/${piece.name}.gltf`);
});

export default function CastleGenerator() {
    const [pieces, setPieces] = useState<PlacedPiece[]>([]);
    const groupRef = useRef<any>(null);

    // Load the actual models mapped to their rules
    const gltfModels = useMemo(() => {
        const models: Record<string, ReturnType<typeof useGLTF>> = {};
        Object.values(CASTLE_PIECES).forEach((piece) => {
            // eslint-disable-next-line react-hooks/rules-of-hooks
            models[piece.name] = useGLTF(`/models/${piece.name}.gltf`);
        });
        return models;
    }, []);


    const generateCastle = (config: GenerationConfig = DEFAULT_CONFIG) => {
        console.log("Generating procedural castle...", config);
        const newPieces = generateRandomCastle("closed", Math.random(), config);
        setPieces(newPieces);
        window.dispatchEvent(new CustomEvent("castle-generated", { detail: newPieces }));
    };

    const loadPreset = (preset: CastlePreset) => {
        console.log("Loading preset:", preset.name);
        const newPieces = loadPresetPieces(preset);
        setPieces(newPieces);
        window.dispatchEvent(new CustomEvent("castle-generated", { detail: newPieces }));
    };

    useEffect(() => {
        // Load first preset on start
        if (CASTLE_PRESETS.length > 0) {
            loadPreset(CASTLE_PRESETS[0]);
        }

        // Listen for UI events
        const handleGenerate = (e: any) => {
            const config = (e as CustomEvent).detail || DEFAULT_CONFIG;
            generateCastle(config);
        };
        const handlePreset = (e: any) => {
            const preset = (e as CustomEvent).detail as CastlePreset;
            if (preset) loadPreset(preset);
        };
        const handleExportSTL = async (e: any) => {
            const presetName = (e as CustomEvent).detail || "castle";
            if (groupRef.current) {
                console.log(`Generating STL export for ${presetName}.stl...`);
                const exporter = new STLExporter();
                const stlString = exporter.parse(groupRef.current);

                // Use modern File System Access API if available to bypass download managers
                if ('showSaveFilePicker' in window) {
                    try {
                        const fileHandle = await (window as any).showSaveFilePicker({
                            suggestedName: `${presetName}.stl`,
                            types: [{
                                description: 'STL 3D Model',
                                accept: { 'model/stl': ['.stl'] },
                            }],
                        });
                        const writable = await fileHandle.createWritable();
                        await writable.write(stlString);
                        await writable.close();
                        console.log("STL saved successfully!");
                        return; // Exit early if successful
                    } catch (err: any) {
                        // User cancelled the prompt
                        if (err.name === 'AbortError') return;
                        console.error("SaveFilePicker failed, falling back...", err);
                    }
                }

                // Fallback for older browsers or if showSaveFilePicker failed
                const blob = new Blob([stlString], { type: "application/octet-stream" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.style.display = "none";
                link.href = url;
                link.setAttribute("download", `${presetName}.stl`);
                document.body.appendChild(link);
                link.click();

                // Cleanup
                setTimeout(() => {
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                }, 2000);
            }
        };

        window.addEventListener("generate-castle", handleGenerate);
        window.addEventListener("load-preset", handlePreset);
        window.addEventListener("export-stl", handleExportSTL);
        return () => {
            window.removeEventListener("generate-castle", handleGenerate);
            window.removeEventListener("load-preset", handlePreset);
            window.removeEventListener("export-stl", handleExportSTL);
        };
    }, []);

    return (
        <group ref={groupRef}>
            {pieces.map((p) => {
                const def = CASTLE_PIECES[p.pieceName];
                if (!def) return null;

                // Retrieve the pre-loaded 3D Model
                const gltf = gltfModels[p.pieceName];

                // Some GLTF loaders return an array. We ensure we are grabbing the object with the scene.
                const gltfData = Array.isArray(gltf) ? gltf[0] : gltf;

                // Clone the scene so we can use the same model multiple times (instancing)
                const clonedScene = SkeletonUtils.clone(gltfData.scene);

                // Enable shadow casting and receiving for all meshes within the cloned object
                clonedScene.traverse((child: any) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                        const matKey = getMaterialKey(p.pieceName, child.name);
                        const mats = getMaterials();
                        if (mats[matKey]) child.material = mats[matKey];
                    }
                });

                // Calculate footprint size based on rotation to find the true geographic center
                const isRotated90 = Math.abs(p.rotation || 0) === Math.PI / 2 || Math.abs(p.rotation || 0) === (Math.PI * 3) / 2;
                const sizeX = isRotated90 ? def.gridSize[1] : def.gridSize[0];
                const sizeZ = isRotated90 ? def.gridSize[0] : def.gridSize[1];

                const centerX = p.position[0] + (sizeX * GRID_UNIT) / 2;
                const centerZ = p.position[2] + (sizeZ * GRID_UNIT) / 2;

                return (
                    <group
                        key={p.id}
                        position={[centerX, p.position[1], centerZ]}
                        rotation={[0, p.rotation || 0, 0]}
                    >
                        <primitive
                            object={clonedScene}
                            position={[0, 0, 0]}
                        />
                    </group>
                );
            })}
        </group>
    );
}
