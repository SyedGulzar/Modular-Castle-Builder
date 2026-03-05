import { CASTLE_PIECES, GRID_UNIT } from "./castleRules";
import type { PieceDef } from "./castleRules";

export interface PlacedPiece {
    id: string;
    pieceName: string;
    position: [number, number, number]; // x, y, z
    rotation: number; // in radians, around Y axis
}

export interface GenerationConfig {
    mode: 'gridSize' | 'objectCount';
    targetPieceCount: number;
    gridWidth: number;
    gridDepth: number;
    maxHouses: number;
    maxStaircases: number;
    towerMinBlocks: number;
    towerMaxBlocks: number;
    gateTowers: boolean;       // Flanking towers beside the gatehouse
    midWallTowers: boolean;    // Mid-wall towers along long walls
}

export const DEFAULT_CONFIG: GenerationConfig = {
    mode: 'objectCount',
    targetPieceCount: 30,
    gridWidth: 16,
    gridDepth: 12,
    maxHouses: 3,
    maxStaircases: 1,
    towerMinBlocks: 1,
    towerMaxBlocks: 2,
    gateTowers: false,
    midWallTowers: false,
};

export interface GridCell {
    occupiedBy: string | null;
    height: number;
}

export class GridSystem {
    cells: Map<string, GridCell>;

    constructor() {
        this.cells = new Map();
    }

    // Convert (x,z) to string key
    private getKey(x: number, z: number): string {
        return `${x},${z}`;
    }

    // Check if a space is available for a piece of given gridSize
    // Returns max height of the area
    public checkArea(x: number, z: number, sizeX: number, sizeZ: number): { available: boolean; height: number } {
        let maxHeight = 0;
        let baseHeight = -1; // -1 means uninitialized

        for (let ix = 0; ix < sizeX; ix++) {
            for (let iz = 0; iz < sizeZ; iz++) {
                const key = this.getKey(x + ix, z + iz);
                const cell = this.cells.get(key) || { occupiedBy: null, height: 0 };

                // If the area isn't perfectly flat (within this footprint), it's invalid for placement
                if (baseHeight === -1) {
                    baseHeight = cell.height;
                } else if (baseHeight !== cell.height) {
                    // Footprint is uneven
                    return { available: false, height: Math.max(maxHeight, cell.height) };
                }

                maxHeight = Math.max(maxHeight, cell.height);
            }
        }

        // Check top peg requirement: can we actually stack here?
        // For simplicity, we assume we can stack if the area is flat and non-zero
        // Real strict logic requires matching the exact 'peg' of the piece below
        return { available: true, height: maxHeight };
    }

    // Mark grid cells as occupied and increase height
    public place(x: number, z: number, piece: PieceDef, rotation: number = 0): { y: number } {
        // Rotation alters footprint
        let sizeX = piece.gridSize[0];
        let sizeZ = piece.gridSize[1];

        // Swap if rotated 90 or 270 degrees
        if (Math.abs(rotation) === Math.PI / 2 || Math.abs(rotation) === (Math.PI * 3) / 2) {
            sizeX = piece.gridSize[1];
            sizeZ = piece.gridSize[0];
        }

        const { available, height } = this.checkArea(x, z, sizeX, sizeZ);
        if (!available) {
            console.warn(`Cannot place ${piece.name} at ${x},${z} - uneven footing.`);
        }

        // Place and update map heights
        for (let ix = 0; ix < sizeX; ix++) {
            for (let iz = 0; iz < sizeZ; iz++) {
                const key = this.getKey(x + ix, z + iz);
                this.cells.set(key, {
                    occupiedBy: piece.name,
                    height: height + piece.height
                });
            }
        }

        return { y: height };
    }
}

export function generateRandomCastle(mode: "open" | "closed", seed: number = Date.now(), config: GenerationConfig = DEFAULT_CONFIG): PlacedPiece[] {
    const pieces: PlacedPiece[] = [];
    const grid = new GridSystem();
    let idCounter = 0;

    // Simple Pseudo-Random
    const random = () => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
    };

    if (mode === "closed") {
        // === OBJECT COUNT MODE: Auto-calculate grid size ===
        let width = config.gridWidth;
        let depth = config.gridDepth;

        if (config.mode === 'objectCount') {
            const target = Math.max(15, config.targetPieceCount); // Minimum viable castle
            // Estimate pieces per tower: base + midBlocks + cap ≈ 2 + avg mid
            const avgMidBlocks = Math.ceil((config.towerMinBlocks + config.towerMaxBlocks) / 2);
            const avgTowerPieces = avgMidBlocks + 1; // blocks + cap
            const cornerPieces = 4 * avgTowerPieces;
            const gatePiece = 1;
            const stairs = Math.min(config.maxStaircases, 3);
            const fixedOverhead = cornerPieces + gatePiece + stairs;

            // Remaining budget for walls + courtyard houses
            const remaining = Math.max(4, target - fixedOverhead);
            // ~70% walls, ~30% houses
            const wallBudget = Math.max(4, Math.floor(remaining * 0.7));

            // wallCount ≈ 2*floor((W-4)/4) + 2*floor((D-4)/4)
            // Simplified: (W + D - 8) / 2 ≈ wallBudget
            // W + D ≈ 2 * wallBudget + 8
            const perimeter = 2 * wallBudget + 8;

            // Slightly wider than deep (4:3 ratio)
            // MUST be multiples of 4 so wall spans (dim-4) are divisible by 4 → no 2-unit gaps
            width = Math.max(8, Math.round(perimeter * 0.55 / 4) * 4);  // Multiple of 4
            depth = Math.max(8, Math.round(perimeter * 0.45 / 4) * 4);  // Multiple of 4

            // Cap at reasonable maximums (keep as multiples of 4)
            width = Math.min(40, width);
            depth = Math.min(40, depth);
        }

        // Center offset: shift all pieces so the castle is centered at world origin
        const offsetX = (width * GRID_UNIT) / 2;
        const offsetZ = (depth * GRID_UNIT) / 2;

        // Helper to add pieces
        const addPiece = (pieceName: string, cx: number, cz: number, rot: number = 0) => {
            const def = CASTLE_PIECES[pieceName];
            if (!def) return;
            const { y } = grid.place(cx, cz, def, rot);
            pieces.push({
                id: `p_${idCounter++}`,
                pieceName,
                position: [cx * GRID_UNIT - offsetX, y, cz * GRID_UNIT - offsetZ],
                rotation: rot
            });
            return y;
        };

        // --- Modular Generation Functions ---

        const buildCornerTower = (cx: number, cz: number) => {
            const type = random() > 0.5 ? "Square" : "Round";
            // 1. Base must be a Block (Solid or Window)
            const baseType = random() > 0.5 ? `Block_${type}_Solid` : `Block_${type}_Window`;
            addPiece(baseType, cx, cz);

            // Build between towerMinBlocks and towerMaxBlocks total base layers
            let numBlocks = 1;
            const targetBlocks = config.towerMinBlocks + Math.floor(random() * (config.towerMaxBlocks - config.towerMinBlocks + 1));
            while (numBlocks < targetBlocks) {
                const midType = random() > 0.5 ? `Block_${type}_Solid` : `Block_${type}_Window`;
                addPiece(midType, cx, cz);
                numBlocks++;
            }

            // 2. Decide how to cap the tower based on strict stacking rules
            if (numBlocks >= 2) {
                addPiece(`Tower_${type}_Grand`, cx, cz);
            } else {
                if (random() > 0.5) {
                    addPiece(`Tower_${type}_Small`, cx, cz);
                    // Variation: ~60% chance of roof on small towers
                    if (random() > 0.4) {
                        addPiece(type === "Square" ? "Roof_Square_Pyramid" : "Roof_Round_Cone", cx, cz);
                    }
                } else {
                    // Sometimes just a roof cap, sometimes bare crenellations
                    if (random() > 0.3) {
                        addPiece(type === "Square" ? "Roof_Square_Pyramid" : "Roof_Round_Cone", cx, cz);
                    }
                }
            }
        };

        // ============================================================
        // WALL LAYOUT PLANNER
        // Guarantees: totalWalls * 4 + numTowers * 2 = span (zero gaps)
        // ============================================================

        type WallSegment = { kind: 'wall' | 'tower'; pos: number };

        const planWallLayout = (start: number, end: number): WallSegment[] => {
            const span = end - start;
            if (span <= 0) return [];

            const result: WallSegment[] = [];

            // If mid-wall towers are disabled OR span is too small, just fill with walls
            if (!config.midWallTowers || span < 10) {
                let cursor = start;
                while (cursor + 4 <= end) {
                    result.push({ kind: 'wall', pos: cursor });
                    cursor += 4;
                }
                return result;
            }

            // Mid-wall towers enabled: find optimal tower count
            // Constraint: (span - 2 * numTowers) must be > 0 and divisible by 4
            // Each segment needs at least 1 wall (4 units) = min 1-wall gap between towers
            const idealTowers = Math.max(1, Math.round(span / 10));
            let chosenTowers = 0;

            for (let delta = 0; delta <= idealTowers + 4; delta++) {
                let found = false;
                for (const candidate of [idealTowers - delta, idealTowers + delta]) {
                    if (candidate < 1) continue;
                    const wallUnits = span - 2 * candidate;
                    if (wallUnits > 0 && wallUnits % 4 === 0) {
                        const totalWalls = wallUnits / 4;
                        // At least 1 wall per segment (= 4 units between towers)
                        if (totalWalls >= candidate + 1) {
                            chosenTowers = candidate;
                            found = true;
                            break;
                        }
                    }
                }
                if (found) break;
            }

            if (chosenTowers === 0) {
                // Fallback: just walls
                let cursor = start;
                while (cursor + 4 <= end) {
                    result.push({ kind: 'wall', pos: cursor });
                    cursor += 4;
                }
                return result;
            }

            // Distribute wall pieces evenly across (chosenTowers + 1) segments
            const wallUnits = span - 2 * chosenTowers;
            const totalWalls = wallUnits / 4;
            const numSegments = chosenTowers + 1;
            const baseWalls = Math.floor(totalWalls / numSegments);
            const extraWalls = totalWalls % numSegments;

            let cursor = start;
            for (let i = 0; i < numSegments; i++) {
                const wallCount = baseWalls + (i < extraWalls ? 1 : 0);
                for (let w = 0; w < wallCount; w++) {
                    result.push({ kind: 'wall', pos: cursor });
                    cursor += 4;
                }
                if (i < chosenTowers) {
                    result.push({ kind: 'tower', pos: cursor });
                    cursor += 2;
                }
            }

            return result;
        };

        // Place a wall layout plan onto the 3D scene for a specific wall side
        const placeWallPlan = (
            plan: WallSegment[],
            wallCoord: number,   // Fixed coordinate (z for horizontal, x for vertical)
            towerCoord: number,  // Tower fixed coordinate (may differ from wall coord)
            rotation: number,
            isVertical: boolean
        ) => {
            plan.forEach(seg => {
                if (seg.kind === 'wall') {
                    const px = isVertical ? wallCoord : seg.pos;
                    const pz = isVertical ? seg.pos : wallCoord;
                    addPiece("Wall_Standard", px, pz, rotation);
                } else {
                    const tx = isVertical ? towerCoord : seg.pos;
                    const tz = isVertical ? seg.pos : towerCoord;
                    buildCornerTower(tx, tz);
                }
            });
        };

        // Build a wall with a gatehouse (reusable for front, back, sides)
        const buildWallWithGate = (
            gridSpan: number,     // total span of this wall axis
            wallCoord: number,    // fixed coordinate for wall pieces
            towerCoord: number,   // fixed coordinate for towers
            rotation: number,
            isVertical: boolean
        ) => {
            let gatePos = Math.floor((gridSpan - 4) / 2);
            // Align gate position so wall sub-spans are divisible by 4
            if (config.gateTowers) {
                // With gate towers: sub-spans are (gatePos-4) and (gridSpan-gatePos-8)
                // Need gatePos ≡ 0 (mod 4) for both to be divisible by 4
                gatePos = Math.round(gatePos / 4) * 4;
            } else {
                // Without gate towers: sub-spans are (gatePos-2) and (gridSpan-gatePos-6)
                // Need gatePos ≡ 2 (mod 4) for both to be divisible by 4
                gatePos = Math.round((gatePos - 2) / 4) * 4 + 2;
            }
            gatePos = Math.max(2, gatePos);

            if (isVertical) {
                addPiece("Wall_Gatehouse", wallCoord, gatePos, rotation);
            } else {
                addPiece("Wall_Gatehouse", gatePos, wallCoord, rotation);
            }

            // Flanking gate towers if enabled
            if (config.gateTowers) {
                const leftTowerPos = gatePos - 2;
                const rightTowerPos = gatePos + 4;
                // Require min 2-unit gap from corner towers (corners at 0-1 and gridSpan-2 to gridSpan-1)
                const leftOk = leftTowerPos >= 4;  // Gap from corner at 0-1
                const rightOk = rightTowerPos + 2 <= gridSpan - 4;  // Gap from corner at gridSpan-2
                if (leftOk) {
                    const tx = isVertical ? towerCoord : leftTowerPos;
                    const tz = isVertical ? leftTowerPos : towerCoord;
                    buildCornerTower(tx, tz);
                }
                if (rightOk) {
                    const tx = isVertical ? towerCoord : rightTowerPos;
                    const tz = isVertical ? rightTowerPos : towerCoord;
                    buildCornerTower(tx, tz);
                }
                // Fill walls between corners and gate towers
                const leftWallEnd = leftOk ? leftTowerPos : gatePos;
                const rightWallStart = rightOk ? rightTowerPos + 2 : gatePos + 4;

                const leftPlan = planWallLayout(2, leftWallEnd);
                placeWallPlan(leftPlan, wallCoord, towerCoord, rotation, isVertical);
                const rightPlan = planWallLayout(rightWallStart, gridSpan - 2);
                placeWallPlan(rightPlan, wallCoord, towerCoord, rotation, isVertical);
            } else {
                // No gate towers: walls on each side of gate
                const leftPlan = planWallLayout(2, gatePos);
                placeWallPlan(leftPlan, wallCoord, towerCoord, rotation, isVertical);
                const rightPlan = planWallLayout(gatePos + 4, gridSpan - 2);
                placeWallPlan(rightPlan, wallCoord, towerCoord, rotation, isVertical);
            }
        };

        // Rule 4: Place staircase snapped to an actual wall piece on that side
        const placeStaircase = (wallChoice: number, gridWidth: number, gridDepth: number) => {
            // Find actual wall pieces on the chosen wall side
            const wallPieces = pieces.filter(p => p.pieceName === "Wall_Standard");

            if (wallChoice === 0) {
                // Left wall: walls at x=0
                const leftWalls = wallPieces.filter(p => p.position[0] === 0);
                if (leftWalls.length > 0) {
                    const wall = leftWalls[Math.floor(random() * leftWalls.length)];
                    const wz = wall.position[2] / GRID_UNIT;
                    addPiece("Accessory_Staircase", 1 - 0.125, wz, Math.PI);
                }
            } else if (wallChoice === 1) {
                // Right wall: walls at x=(width-1)*GRID_UNIT
                const rightWalls = wallPieces.filter(p => p.position[0] === (gridWidth - 1) * GRID_UNIT);
                if (rightWalls.length > 0) {
                    const wall = rightWalls[Math.floor(random() * rightWalls.length)];
                    const wz = wall.position[2] / GRID_UNIT;
                    addPiece("Accessory_Staircase", gridWidth - 3 + 0.125, wz, 0);
                }
            } else {
                // Back wall: walls at z=(depth-1)*GRID_UNIT
                const backWalls = wallPieces.filter(p =>
                    p.position[2] === (gridDepth - 1) * GRID_UNIT &&
                    p.pieceName === "Wall_Standard"
                );
                if (backWalls.length > 0) {
                    const wall = backWalls[Math.floor(random() * backWalls.length)];
                    const wx = wall.position[0] / GRID_UNIT;
                    addPiece("Accessory_Staircase", wx, gridDepth - 3 + 0.125, -Math.PI / 2);
                }
            }
        };

        // --- Execute Generation ---

        // 1. Four corner towers
        const corners = [
            { x: 0, z: 0 },
            { x: width - 2, z: 0 },
            { x: 0, z: depth - 2 },
            { x: width - 2, z: depth - 2 }
        ];
        corners.forEach(c => buildCornerTower(c.x, c.z));

        // 2. Walls with gates
        // Front wall always has a gate
        buildWallWithGate(width, 0, 0, 0, false);

        // Rule 3: Back wall gets a gate if width > 24
        if (width > 24) {
            buildWallWithGate(width, depth - 1, depth - 2, Math.PI, false);
        } else {
            const backPlan = planWallLayout(2, width - 2);
            placeWallPlan(backPlan, depth - 1, depth - 2, Math.PI, false);
        }

        // Left wall: gate if depth > 24
        if (depth > 24) {
            buildWallWithGate(depth, 0, 0, Math.PI / 2, true);
        } else {
            const leftPlan = planWallLayout(2, depth - 2);
            placeWallPlan(leftPlan, 0, 0, Math.PI / 2, true);
        }

        // Right wall: gate if depth > 24
        if (depth > 24) {
            buildWallWithGate(depth, width - 1, width - 2, -Math.PI / 2, true);
        } else {
            const rightPlan = planWallLayout(2, depth - 2);
            placeWallPlan(rightPlan, width - 1, width - 2, -Math.PI / 2, true);
        }

        // 3. Populate Courtyard (Stairs & Houses)
        // Enforce: max 1 staircase per wall. Available walls: 0=Left, 1=Right, 2=Back
        const availableWalls = [0, 1, 2];
        const stairsToPlace = Math.min(config.maxStaircases, availableWalls.length);
        for (let s = 0; s < stairsToPlace; s++) {
            const idx = Math.floor(random() * availableWalls.length);
            const wallChoice = availableWalls.splice(idx, 1)[0]; // Pick and remove
            placeStaircase(wallChoice, width, depth);
        }

        // Houses: in objectCount mode, fill remaining budget; in gridSize mode, use maxHouses
        const structuralCount = pieces.length;
        let housesToPlace: number;
        if (config.mode === 'objectCount') {
            housesToPlace = Math.max(0, config.targetPieceCount - structuralCount);
        } else {
            housesToPlace = config.maxHouses;
        }

        // Place houses in courtyard with collision checking
        let housesPlaced = 0;
        let attempts = 0;
        const maxAttempts = housesToPlace * 5; // Avoid infinite loops
        while (housesPlaced < housesToPlace && attempts < maxAttempts) {
            const hx = 3 + Math.floor(random() * Math.max(1, width - 8));
            const hz = 3 + Math.floor(random() * Math.max(1, depth - 8));
            if (grid.checkArea(hx, hz, 2, 2).height === 0) { // On the ground, no overlap
                addPiece("Block_House", hx, hz, random() > 0.5 ? Math.PI / 2 : 0);
                housesPlaced++;
            }
            attempts++;
        }

        // If still under target in objectCount mode, trim excess pieces
        if (config.mode === 'objectCount' && pieces.length > config.targetPieceCount) {
            pieces.length = config.targetPieceCount;
        }

    } else {
        // === OPEN GENERATION ALGORITHM ===
        // Snake walker layout
        // Not fully fleshed out for this demo step to keep it concise,
        // defaults to just a straight wall with a few towers to prove logic.
        let currX = 0;
        const addOpenPiece = (pieceName: string) => {
            const def = CASTLE_PIECES[pieceName];
            if (!def) return;
            const { y } = grid.place(currX, 0, def);
            pieces.push({
                id: `op_${idCounter++}`,
                pieceName,
                position: [currX * GRID_UNIT, y, 0],
                rotation: 0
            });
            return y;
        };

        addOpenPiece("Tower_Round_Small");
        addOpenPiece("Tower_Round_Grand");
        currX += 2;
        addOpenPiece("Wall_Standard");
        currX += 4;
        addOpenPiece("Tower_Square_Small");
        addOpenPiece("Roof_Square_Pyramid");
        currX += 2;
        addOpenPiece("Wall_Standard");
    }

    return pieces;
}
