import { useEffect, useState, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { CASTLE_PIECES, GRID_UNIT } from "./castleRules";
import { useGLTF, TransformControls } from "@react-three/drei";
import { SkeletonUtils, STLExporter } from "three-stdlib";
import { exportTo3MF } from "three-3mf-exporter";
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

export default function CastleGenerator({ pieces, setPieces, activeTab }: any) {
    const groupRef = useRef<any>(null);
    const planeRef = useRef<any>(null);
    const draggingGizmoRef = useRef<boolean>(false);

    // Manual build mode states
    const [ghostPiece, setGhostPiece] = useState<{ name: string; position: [number, number, number] } | null>(null);
    const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
    const [transformMode, setTransformMode] = useState<"translate" | "rotate">("translate");

    const { camera, raycaster, pointer, scene, gl } = useThree();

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
        if (activeTab === "manual") return; // Don't auto-generate if user is building manually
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
        if (activeTab !== "manual") {
            setGhostPiece(null);
        }

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!selectedPieceId) return;

            if (e.key === "Delete" || e.key === "Backspace") {
                setPieces((prev: PlacedPiece[]) => prev.filter(p => p.id !== selectedPieceId));
                setSelectedPieceId(null);
            } else if (e.key === "r" || e.key === "R") {
                setPieces((prev: PlacedPiece[]) => prev.map(p => {
                    if (p.id !== selectedPieceId) return p;
                    const def = CASTLE_PIECES[p.pieceName];
                    const nearest90Old = Math.round((p.rotation || 0) / (Math.PI / 2)) * (Math.PI / 2);
                    const rotIndex = Math.round(nearest90Old / (Math.PI / 2));
                    const isRotated90 = Math.abs(rotIndex % 2) === 1;
                    const sizeX = isRotated90 ? def.gridSize[1] : def.gridSize[0];
                    const sizeZ = isRotated90 ? def.gridSize[0] : def.gridSize[1];
                    const centerX = p.position[0] + (sizeX * GRID_UNIT) / 2;
                    const centerZ = p.position[2] + (sizeZ * GRID_UNIT) / 2;

                    const newRotation = (p.rotation || 0) + Math.PI / 4;
                    const nearest90New = Math.round(newRotation / (Math.PI / 2)) * (Math.PI / 2);
                    const newRotIndex = Math.round(nearest90New / (Math.PI / 2));
                    const newIsRotated = Math.abs(newRotIndex % 2) === 1;
                    const newSizeX = newIsRotated ? def.gridSize[1] : def.gridSize[0];
                    const newSizeZ = newIsRotated ? def.gridSize[0] : def.gridSize[1];
                    const newCornerX = centerX - (newSizeX * GRID_UNIT) / 2;
                    const newCornerZ = centerZ - (newSizeZ * GRID_UNIT) / 2;

                    return { ...p, rotation: newRotation, position: [newCornerX, p.position[1], newCornerZ] };
                }));
            } else if (e.key === "t" || e.key === "T") {
                setTransformMode("translate");
            } else if (e.key === "e" || e.key === "E") {
                setTransformMode("rotate");
            } else if (e.key === "Escape") {
                setSelectedPieceId(null);
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        const handleDragOver = (e: DragEvent) => {
            e.preventDefault(); // Necessary to allow dropping
            if (!planeRef.current) return;

            // Update pointer coordinates for raycaster based on canvas bounds
            const rect = gl.domElement.getBoundingClientRect();
            pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

            raycaster.setFromCamera(pointer, camera);
            const intersects = raycaster.intersectObject(planeRef.current);

            if (intersects.length > 0) {
                const point = intersects[0].point;
                // Snap to Grid (GRID_UNIT = 3 usually)
                const snapSize = GRID_UNIT;
                const snappedX = Math.round(point.x / snapSize) * snapSize;
                const snappedZ = Math.round(point.z / snapSize) * snapSize;

                const draggedName = e.dataTransfer?.types.includes('piecename'); // Check if valid drag

                setGhostPiece(prev => {
                    if (!prev) return null; // We'll set the name in dragEnter or global state
                    return { ...prev, position: [snappedX, 0, snappedZ] };
                });
            }
        };

        const handleDrop = (e: DragEvent) => {
            e.preventDefault();
            const pieceName = e.dataTransfer?.getData("pieceName");
            if (!pieceName || !CASTLE_PIECES[pieceName]) return;

            if (planeRef.current) {
                const rect = gl.domElement.getBoundingClientRect();
                pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
                raycaster.setFromCamera(pointer, camera);
                const intersects = raycaster.intersectObject(planeRef.current);

                if (intersects.length > 0) {
                    const point = intersects[0].point;
                    const snapSize = GRID_UNIT;
                    const snappedX = Math.round(point.x / snapSize) * snapSize;
                    const snappedZ = Math.round(point.z / snapSize) * snapSize;

                    const newId = Math.random().toString(36).substring(2, 11);

                    setPieces((prev: PlacedPiece[]) => [
                        ...prev,
                        {
                            id: newId,
                            pieceName,
                            position: [snappedX, 0, snappedZ],
                            rotation: 0
                        }
                    ]);
                    setSelectedPieceId(newId);
                }
            }
            setGhostPiece(null);
        };

        const handleDragEnter = (e: DragEvent) => {
            // We can't predictably read dataTransfer.getData in dragEnter on all browsers
            // So we'll dispatch an event from App.tsx onDragStart instead.
        };

        window.addEventListener("dragover", handleDragOver);
        window.addEventListener("drop", handleDrop);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("dragover", handleDragOver);
            window.removeEventListener("drop", handleDrop);
        };
    }, [activeTab, camera, pointer, raycaster, setPieces, selectedPieceId, gl.domElement]);

    useEffect(() => {
        // Global listener for drag start so we know WHAT piece is the ghost
        const handleSetGhost = (e: any) => {
            setGhostPiece({ name: e.detail, position: [0, 0, 0] });
        };
        const handleClearGhost = () => setGhostPiece(null);

        window.addEventListener("set-ghost-piece", handleSetGhost);
        window.addEventListener("clear-ghost-piece", handleClearGhost);
        return () => {
            window.removeEventListener("set-ghost-piece", handleSetGhost);
            window.removeEventListener("clear-ghost-piece", handleClearGhost);
        }
    }, []);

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

        const handleExport3MF = async (e: any) => {
            const presetName = (e as CustomEvent).detail || "castle";
            if (groupRef.current) {
                console.log(`Generating 3MF export for ${presetName}.3mf...`);
                try {
                    // three-3mf-exporter creates a single colored "object" out of nested groups, 
                    // which prevents separate part coloring (like the Gatehouse Portcullis vs Stone).
                    // To fix this, we create a flattened export group where every mesh is a direct child
                    // and maintains its world position.
                    const exportGroup = new THREE.Group();
                    groupRef.current.updateMatrixWorld(true);

                    groupRef.current.traverse((child: any) => {
                        if (child.isMesh) {
                            const clonedMesh = child.clone();
                            // Apply the absolute world transform so it sits in the correct final spot
                            child.updateWorldMatrix(true, false);
                            clonedMesh.matrix.copy(child.matrixWorld);
                            clonedMesh.matrix.decompose(clonedMesh.position, clonedMesh.quaternion, clonedMesh.scale);
                            exportGroup.add(clonedMesh);
                        }
                    });

                    const blob = await exportTo3MF(exportGroup);

                    if ('showSaveFilePicker' in window) {
                        try {
                            const fileHandle = await (window as any).showSaveFilePicker({
                                suggestedName: `${presetName}.3mf`,
                                types: [{
                                    description: '3D Manufacturing Format',
                                    accept: { 'model/3mf': ['.3mf'] },
                                }],
                            });
                            const writable = await fileHandle.createWritable();
                            await writable.write(blob);
                            await writable.close();
                            console.log("3MF saved successfully!");
                            return;
                        } catch (err: any) {
                            if (err.name === 'AbortError') return;
                            console.error("SaveFilePicker failed, falling back...", err);
                        }
                    }

                    // Fallback
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.style.display = "none";
                    link.href = url;
                    link.setAttribute("download", `${presetName}.3mf`);
                    document.body.appendChild(link);
                    link.click();

                    setTimeout(() => {
                        document.body.removeChild(link);
                        URL.revokeObjectURL(url);
                    }, 2000);
                } catch (err) {
                    console.error("Failed to generate 3MF:", err);
                }
            }
        };

        window.addEventListener("generate-castle", handleGenerate);
        window.addEventListener("load-preset", handlePreset);
        window.addEventListener("export-stl", handleExportSTL);
        window.addEventListener("export-3mf", handleExport3MF);
        return () => {
            window.removeEventListener("generate-castle", handleGenerate);
            window.removeEventListener("load-preset", handlePreset);
            window.removeEventListener("export-stl", handleExportSTL);
            window.removeEventListener("export-3mf", handleExport3MF);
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
                const nearest90 = Math.round((p.rotation || 0) / (Math.PI / 2)) * (Math.PI / 2);
                const rotIndex = Math.round(nearest90 / (Math.PI / 2));
                const isRotated90 = Math.abs(rotIndex % 2) === 1;
                const sizeX = isRotated90 ? def.gridSize[1] : def.gridSize[0];
                const sizeZ = isRotated90 ? def.gridSize[0] : def.gridSize[1];

                const centerX = p.position[0] + (sizeX * GRID_UNIT) / 2;
                const centerZ = p.position[2] + (sizeZ * GRID_UNIT) / 2;

                const position: [number, number, number] = [centerX, p.position[1], centerZ];
                const isSelected = p.id === selectedPieceId;

                const pieceContent = (
                    <group
                        key={p.id}
                        position={isSelected ? [0, 0, 0] : position}
                        rotation={isSelected ? [0, 0, 0] : [0, p.rotation || 0, 0]}
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPieceId(p.id);
                        }}
                    >
                        {/* Highlight slightly if selected to give feedback besides TransformControls */}
                        <primitive
                            object={clonedScene}
                            position={[0, 0, 0]}
                        />
                        {isSelected && (
                            <mesh position={[0, 0.25, 0]}>
                                <boxGeometry args={[def.gridSize[0] * GRID_UNIT + 0.2, 0.5, def.gridSize[1] * GRID_UNIT + 0.2]} />
                                <meshBasicMaterial color="#00B0F0" wireframe transparent opacity={0.5} />
                            </mesh>
                        )}
                    </group>
                );

                if (isSelected) {
                    return (
                        <TransformControls
                            key={`tc-${p.id}-${transformMode}`} // force re-mount on mode change
                            mode={transformMode}
                            showY={true} // Needed for both up/down translation and Y-axis rotation
                            showX={transformMode === "translate"}
                            showZ={transformMode === "translate"}
                            translationSnap={GRID_UNIT}
                            rotationSnap={Math.PI / 4}
                            position={position}
                            rotation={[0, p.rotation || 0, 0]}
                            onMouseDown={() => {
                                draggingGizmoRef.current = true;
                            }}
                            onMouseUp={(e: any) => {
                                setTimeout(() => { draggingGizmoRef.current = false; }, 50); // slight delay so the global click fires while this is still true
                                if (e?.target?.object) {
                                    const obj = e.target.object;

                                    if (transformMode === "translate") {
                                        const newX = obj.position.x - (sizeX * GRID_UNIT) / 2;
                                        const newY = Math.max(0, obj.position.y); // Prevent dipping below grid
                                        const newZ = obj.position.z - (sizeZ * GRID_UNIT) / 2;
                                        setPieces((prev: PlacedPiece[]) => prev.map(piece =>
                                            piece.id === p.id
                                                ? { ...piece, position: [newX, newY, newZ] }
                                                : piece
                                        ));
                                    } else if (transformMode === "rotate") {
                                        // Pull a safe Y-axis rotation by forcing YXZ order from the quaternion
                                        // Prevents Three.js Euler gimbal lock where rotating 180 degrees flips the axes
                                        const euler = new THREE.Euler().setFromQuaternion(obj.quaternion, 'YXZ');
                                        const snappedRotation = Math.round(euler.y / (Math.PI / 4)) * (Math.PI / 4);
                                        const nearest90New = Math.round(snappedRotation / (Math.PI / 2)) * (Math.PI / 2);
                                        const newRotIndex = Math.round(nearest90New / (Math.PI / 2));
                                        const newIsRotated = Math.abs(newRotIndex % 2) === 1;
                                        const newSizeX = newIsRotated ? def.gridSize[1] : def.gridSize[0];
                                        const newSizeZ = newIsRotated ? def.gridSize[0] : def.gridSize[1];

                                        // Keep center fixed
                                        const newCornerX = centerX - (newSizeX * GRID_UNIT) / 2;
                                        const newCornerZ = centerZ - (newSizeZ * GRID_UNIT) / 2;

                                        setPieces((prev: PlacedPiece[]) => prev.map(piece =>
                                            piece.id === p.id
                                                ? { ...piece, rotation: snappedRotation, position: [newCornerX, p.position[1], newCornerZ] }
                                                : piece
                                        ));
                                    }
                                }
                            }}
                        >
                            {pieceContent}
                        </TransformControls>
                    );
                }

                return pieceContent;
            })}

            {/* Invisible Ground Plane for Drag and Drop Raycasting */}
            <mesh
                ref={planeRef}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0, 0]}
                receiveShadow
                onClick={() => {
                    if (!draggingGizmoRef.current) {
                        setSelectedPieceId(null);
                    }
                }}
                onPointerOver={() => {
                    // We will rely on onDragOver from the HTML side pushing state
                }}
                onPointerMove={(e) => {
                    e.stopPropagation();
                    // This event is fired continuously by Three.js when mouse is over
                    // However we need to integrate with HTML5 Drag Events. 
                    // The easiest way is a document-level 'dragover' bound to the window/canvas.
                }}
            >
                <planeGeometry args={[1000, 1000]} />
                <meshBasicMaterial visible={false} color="red" />
            </mesh>

            {/* Ghost Piece Rendering */}
            {ghostPiece && CASTLE_PIECES[ghostPiece.name] && gltfModels[ghostPiece.name] && (() => {
                const def = CASTLE_PIECES[ghostPiece.name];
                const sizeX = def.gridSize[0];
                const sizeZ = def.gridSize[1];
                const centerX = ghostPiece.position[0] + (sizeX * GRID_UNIT) / 2;
                const centerZ = ghostPiece.position[2] + (sizeZ * GRID_UNIT) / 2;

                return (
                    <group
                        position={[centerX, ghostPiece.position[1], centerZ]}
                    >
                        <primitive
                            object={SkeletonUtils.clone(
                                Array.isArray(gltfModels[ghostPiece.name])
                                    ? (gltfModels[ghostPiece.name] as any)[0].scene
                                    : (gltfModels[ghostPiece.name] as any).scene
                            )}
                        />
                    </group>
                );
            })()}
        </group>
    );
}
