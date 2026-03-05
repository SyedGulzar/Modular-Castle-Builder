import * as THREE from "three";

// ===================================================================
// Material Palette — Editable castle piece materials
// Each entry maps a material slot name to its color and PBR properties.
// Sub-meshes (like Wall_Portcullis inside Wall_Gatehouse) have their own slots.
// ===================================================================

export interface MaterialSlot {
    label: string;       // Display name in UI
    color: string;       // Hex color
    roughness: number;
    metalness: number;
}

// Default material palette
export const DEFAULT_PALETTE: Record<string, MaterialSlot> = {
    // Walls
    wall: { label: "Walls", color: "#c7823d", roughness: 0.85, metalness: 0.05 },
    portcullis: { label: "Gate Portcullis", color: "#262421", roughness: 0.60, metalness: 0.35 },

    // Blocks (tower bases)
    block: { label: "Tower Blocks", color: "#c7823d", roughness: 0.85, metalness: 0.05 },

    // Tower caps
    tower: { label: "Tower Caps", color: "#c7823d", roughness: 0.80, metalness: 0.05 },

    // Roofs
    roof: { label: "Roofs", color: "#bd0e0f", roughness: 0.65, metalness: 0.02 },

    // Houses
    house: { label: "Houses", color: "#2e6d18", roughness: 0.80, metalness: 0.03 },

    // Accessories
    staircase: { label: "Staircases", color: "#c7823d", roughness: 0.85, metalness: 0.05 },
};

// ===================================================================
// Live THREE.js material instances — rebuilt when palette changes
// ===================================================================

let materialCache: Record<string, THREE.MeshStandardMaterial> = {};

export function buildMaterials(palette: Record<string, MaterialSlot>): Record<string, THREE.MeshStandardMaterial> {
    // Dispose old materials
    Object.values(materialCache).forEach(m => m.dispose());

    materialCache = {};
    for (const [key, slot] of Object.entries(palette)) {
        materialCache[key] = new THREE.MeshStandardMaterial({
            color: slot.color,
            roughness: slot.roughness,
            metalness: slot.metalness,
        });
    }
    return materialCache;
}

// ===================================================================
// Map piece name + mesh name → material slot key
// ===================================================================

export function getMaterialKey(pieceName: string, meshName?: string): string {
    // Sub-mesh overrides (e.g., Wall_Gatehouse has Wall_Portcullis child)
    if (meshName === "Wall_Portcullis") return "portcullis";

    // Piece-level mapping
    if (pieceName.startsWith("Wall_")) return "wall";
    if (pieceName.startsWith("Roof_")) return "roof";
    if (pieceName === "Block_House") return "house";
    if (pieceName.startsWith("Tower_")) return "tower";
    if (pieceName.startsWith("Block_")) return "block";
    if (pieceName.startsWith("Accessory_")) return "staircase";
    return "block";
}

// Initialize with defaults
buildMaterials(DEFAULT_PALETTE);

export function getMaterials(): Record<string, THREE.MeshStandardMaterial> {
    return materialCache;
}
