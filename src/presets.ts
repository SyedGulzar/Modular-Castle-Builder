import { CASTLE_PIECES, GRID_UNIT } from "./castleRules";
import type { PlacedPiece } from "./generator";

// ===================================================================
// Preset Castle Definitions
// ===================================================================

type PS = [string, number, number, number]; // [pieceName, cx, cz, rotation]

export interface CastlePreset {
    id: string;
    name: string;
    description: string;
    category: "small" | "medium" | "large" | "grand";
    width: number;
    depth: number;
    specs: PS[];
}

// ===================================================================
// Builder Helpers
// ===================================================================

const PI = Math.PI;

/** Build a tower stack at (cx, cz): blocks bottom-up, then cap, then optional roof */
function tower(cx: number, cz: number, type: "Square" | "Round", blocks: number, cap: "Grand" | "Small" | "none", roof: boolean): PS[] {
    const ps: PS[] = [];
    for (let i = 0; i < blocks; i++) {
        ps.push([i % 2 === 0 ? `Block_${type}_Solid` : `Block_${type}_Window`, cx, cz, 0]);
    }
    if (cap !== "none") ps.push([`Tower_${type}_${cap}`, cx, cz, 0]);
    if (roof) ps.push([type === "Square" ? "Roof_Square_Pyramid" : "Roof_Round_Cone", cx, cz, 0]);
    return ps;
}



/** Build a rectangle castle: corners + walls + gate + houses + stairs + courtyard towers */
function rectCastle(opts: {
    w: number; d: number;
    corners: Array<{ type: "Square" | "Round"; blocks: number; cap: "Grand" | "Small" | "none"; roof: boolean }>;
    southGateIdx?: number; northGateIdx?: number;
    eastGateIdx?: number; westGateIdx?: number;
    houses?: [number, number][];
    stairs?: [number, number, number?][];
    // Interior courtyard towers (placed fully inside, no wall overlap)
    courtyardTowers?: Array<{ cx: number; cz: number; type: "Square" | "Round"; blocks: number; cap: "Grand" | "Small" | "none"; roof: boolean }>;
}): PS[] {
    const { w, d } = opts;
    const wH = (w - 4) / 4; // walls per horizontal side
    const wV = (d - 4) / 4; // walls per vertical side
    const c = opts.corners;
    const ps: PS[] = [];

    // Corners: BL(0,0), BR(w-2,0), TL(0,d-2), TR(w-2,d-2)
    ps.push(...tower(0, 0, c[0].type, c[0].blocks, c[0].cap, c[0].roof));
    ps.push(...tower(w - 2, 0, c[1].type, c[1].blocks, c[1].cap, c[1].roof));
    ps.push(...tower(0, d - 2, c[2].type, c[2].blocks, c[2].cap, c[2].roof));
    ps.push(...tower(w - 2, d - 2, c[3].type, c[3].blocks, c[3].cap, c[3].roof));

    const stairBoxes: { x1: number, z1: number, x2: number, z2: number }[] = [];

    // Walls (fill between corners)
    for (let i = 0; i < wH; i++) {
        const x = 2 + i * 4;
        ps.push([i === opts.northGateIdx ? "Wall_Gatehouse" : "Wall_Standard", x, 0, 0]);
    }
    for (let i = 0; i < wH; i++) {
        const x = 2 + i * 4;
        const zS = d - 1;
        ps.push([i === opts.southGateIdx ? "Wall_Gatehouse" : "Wall_Standard", x, zS, PI]);
    }
    for (let i = 0; i < wV; i++) {
        const z = 2 + i * 4;
        ps.push([i === opts.westGateIdx ? "Wall_Gatehouse" : "Wall_Standard", 0, z, PI / 2]);
    }
    for (let i = 0; i < wV; i++) {
        const z = 2 + i * 4;
        const xE = w - 1;
        ps.push([i === opts.eastGateIdx ? "Wall_Gatehouse" : "Wall_Standard", xE, z, -PI / 2]);
    }

    if (opts.stairs) {
        const availableSlots: { stX: number, stZ: number, rot: number, distTo: (x: number, z: number) => number, box: { x1: number, z1: number, x2: number, z2: number } }[] = [];

        for (let i = 0; i < wH; i++) {
            if (i !== opts.northGateIdx) {
                const x = 2 + i * 4;
                const stX = x + 1, stZ = 0.875;
                availableSlots.push({
                    stX, stZ, rot: PI / 2,
                    distTo: (sx, sz) => Math.abs(x - sx) + Math.abs(0 - sz),
                    box: { x1: stX, z1: 1, x2: stX + 1, z2: 4 }
                });
            }
        }
        for (let i = 0; i < wH; i++) {
            if (i !== opts.southGateIdx) {
                const x = 2 + i * 4;
                const zS = d - 1;
                const stX = x + 1, stZ = zS - 1.875;
                availableSlots.push({
                    stX, stZ, rot: -PI / 2,
                    distTo: (sx, sz) => Math.abs(x - sx) + Math.abs(zS - sz),
                    box: { x1: stX, z1: zS - 3, x2: stX + 1, z2: zS }
                });
            }
        }
        for (let i = 0; i < wV; i++) {
            if (i !== opts.westGateIdx) {
                const z = 2 + i * 4;
                const stX = 0.875, stZ = z + 1;
                availableSlots.push({
                    stX, stZ, rot: PI,
                    distTo: (sx, sz) => Math.abs(0 - sx) + Math.abs(z - sz),
                    box: { x1: 1, z1: stZ, x2: 4, z2: stZ + 1 }
                });
            }
        }
        for (let i = 0; i < wV; i++) {
            if (i !== opts.eastGateIdx) {
                const z = 2 + i * 4;
                const xE = w - 1;
                const stX = xE - 1.875, stZ = z + 1;
                availableSlots.push({
                    stX, stZ, rot: 0,
                    distTo: (sx, sz) => Math.abs(xE - sx) + Math.abs(z - sz),
                    box: { x1: xE - 3, z1: stZ, x2: xE, z2: stZ + 1 }
                });
            }
        }

        const limit = (w * d <= 96) ? 2 : Infinity;
        let placed = 0;

        for (const [sx, sz] of opts.stairs) {
            if (placed >= limit || availableSlots.length === 0) break;

            availableSlots.sort((a, b) => a.distTo(sx, sz) - b.distTo(sx, sz));
            const slot = availableSlots.shift()!;

            ps.push(["Accessory_Staircase", slot.stX, slot.stZ, slot.rot]);
            stairBoxes.push(slot.box);
            placed++;
        }
    }

    // Courtyard towers (fully inside, no wall overlap)
    if (opts.courtyardTowers) {
        for (const ct of opts.courtyardTowers) {
            const towerBox = { x1: ct.cx, z1: ct.cz, x2: ct.cx + 2, z2: ct.cz + 2 };
            const overlap = stairBoxes.some(sb =>
                !(towerBox.x2 <= sb.x1 || towerBox.x1 >= sb.x2 || towerBox.z2 <= sb.z1 || towerBox.z1 >= sb.z2)
            );
            if (!overlap) {
                ps.push(...tower(ct.cx, ct.cz, ct.type, ct.blocks, ct.cap, ct.roof));
            }
        }
    }

    // Houses (inside courtyard, 2x2 each)
    if (opts.houses) {
        for (const [hx, hz] of opts.houses) {
            const houseBox = { x1: hx, z1: hz, x2: hx + 2, z2: hz + 2 };
            const overlap = stairBoxes.some(sb =>
                !(houseBox.x2 <= sb.x1 || houseBox.x1 >= sb.x2 || houseBox.z2 <= sb.z1 || houseBox.z1 >= sb.z2)
            );
            if (!overlap) {
                ps.push(["Block_House", hx, hz, 0]);
            }
        }
    }

    return ps;
}

// ===================================================================
// Tower shorthand configs
// ===================================================================
const r1 = { type: "Round" as const, blocks: 1, cap: "Small" as const, roof: true };
const r1nr = { type: "Round" as const, blocks: 1, cap: "Small" as const, roof: false };
const s1 = { type: "Square" as const, blocks: 1, cap: "Small" as const, roof: true };
const s1nr = { type: "Square" as const, blocks: 1, cap: "Small" as const, roof: false };
const r2 = { type: "Round" as const, blocks: 2, cap: "Grand" as const, roof: false };
const s2 = { type: "Square" as const, blocks: 2, cap: "Grand" as const, roof: false };
const r3 = { type: "Round" as const, blocks: 3, cap: "Grand" as const, roof: false };
const s3 = { type: "Square" as const, blocks: 3, cap: "Grand" as const, roof: false };
const r4 = { type: "Round" as const, blocks: 4, cap: "Grand" as const, roof: false };
const s4 = { type: "Square" as const, blocks: 4, cap: "Grand" as const, roof: false };

function shift(ps: PS[], dx: number, dz: number): PS[] {
    return ps.map(([name, x, z, rot]) => [name, x + dx, z + dz, rot]);
}

// ===================================================================
// 20 Castle Presets
// ===================================================================
export const CASTLE_PRESETS: CastlePreset[] = [
    // ========== SMALL ==========
    {
        id: "watchtower", name: "Watchtower",
        description: "A compact square fort with 4 varied towers",
        category: "small", width: 8, depth: 8,
        specs: rectCastle({
            w: 8, d: 8, corners: [s1, r1, s1nr, r1nr],
            southGateIdx: 0,
            houses: [[3, 3]],
        })
    },
    {
        id: "guard_post", name: "Guard Post",
        description: "Minimal castle with round towers and a gate",
        category: "small", width: 8, depth: 8,
        specs: rectCastle({
            w: 8, d: 8, corners: [r1, r1, r1nr, r1nr],
            southGateIdx: 0,
            stairs: [[3, 1, PI]],
        })
    },
    {
        id: "outpost", name: "Outpost",
        description: "Taller round towers for border defense",
        category: "small", width: 8, depth: 8,
        specs: rectCastle({
            w: 8, d: 8, corners: [r2, r2, r2, r2],
            southGateIdx: 0,
            houses: [[3, 3]],
            stairs: [[3, 1, PI]],
        })
    },
    {
        id: "border_fort", name: "Border Fort",
        description: "Rectangular fort with houses and mixed towers",
        category: "small", width: 12, depth: 8,
        specs: rectCastle({
            w: 12, d: 8, corners: [s1, r1, s1nr, r1nr],
            southGateIdx: 0,
            houses: [[3, 3], [7, 3]],
            stairs: [[5, 1, PI]],
        })
    },

    // ========== MEDIUM ==========
    {
        id: "manor_house", name: "Manor House",
        description: "Cozy castle focused on interior buildings",
        category: "medium", width: 12, depth: 8,
        specs: rectCastle({
            w: 12, d: 8, corners: [s1, s1, s1nr, s1nr],
            southGateIdx: 0,
            houses: [[3, 1], [5, 3], [7, 1], [7, 3]],
            stairs: [[3, 5, 0]],
        })
    },
    {
        id: "round_keep", name: "Round Keep",
        description: "All round towers, tall and imposing",
        category: "medium", width: 8, depth: 8,
        specs: rectCastle({
            w: 8, d: 8, corners: [r3, r3, r3, r3],
            southGateIdx: 0,
            houses: [[3, 3]],
            stairs: [[3, 1, PI]],
        })
    },
    {
        id: "square_fortress", name: "Square Fortress",
        description: "All square towers with military precision",
        category: "medium", width: 12, depth: 8,
        specs: rectCastle({
            w: 12, d: 8, corners: [s2, s2, s2, s2],
            southGateIdx: 1,
            houses: [[3, 3], [7, 3]],
            stairs: [[5, 1, PI]],
        })
    },
    {
        id: "village_castle", name: "Village Castle",
        description: "Large footprint with a busy courtyard village",
        category: "medium", width: 12, depth: 12,
        specs: rectCastle({
            w: 12, d: 12, corners: [r1, s1, r1nr, s1nr],
            southGateIdx: 0,
            houses: [[3, 1], [7, 1], [3, 5], [5, 3], [7, 5], [5, 7]],
            stairs: [[5, 1, PI], [3, 9, 0]],
        })
    },
    {
        id: "knights_castle", name: "Knight's Castle",
        description: "Classic medium castle with mixed tower styles",
        category: "medium", width: 12, depth: 12,
        specs: rectCastle({
            w: 12, d: 12, corners: [r2, s2, r2, s2],
            southGateIdx: 0,
            houses: [[5, 3], [5, 5], [7, 3]],
            stairs: [[3, 1, PI], [7, 9, 0]],
        })
    },
    {
        id: "merchants_hold", name: "Merchant's Hold",
        description: "Two gates for trade routes — front and back",
        category: "medium", width: 16, depth: 12,
        specs: rectCastle({
            w: 16, d: 12, corners: [r2, r2, r2, r2],
            southGateIdx: 1, northGateIdx: 1,
            houses: [[3, 3], [5, 5], [9, 3], [11, 5]],
            stairs: [[7, 1, PI]],
        })
    },
    {
        id: "barons_castle", name: "Baron's Castle",
        description: "Tall 3-block corner towers with grand caps",
        category: "medium", width: 16, depth: 12,
        specs: rectCastle({
            w: 16, d: 12, corners: [r3, s3, r3, s3],
            southGateIdx: 1,
            houses: [[3, 3], [5, 5], [9, 3]],
            stairs: [[7, 1, PI], [11, 1, PI]],
        })
    },

    // ========== LARGE ==========
    {
        id: "wardens_stronghold", name: "Warden's Stronghold",
        description: "Fortified with a central courtyard tower",
        category: "large", width: 16, depth: 12,
        specs: rectCastle({
            w: 16, d: 12, corners: [r2, r2, r2, r2],
            southGateIdx: 1,
            courtyardTowers: [
                { cx: 7, cz: 3, type: "Round", blocks: 2, cap: "Grand", roof: false },
            ],
            houses: [[3, 3], [5, 5], [9, 5], [11, 3]],
            stairs: [[7, 1, PI], [3, 9, 0]],
        })
    },
    {
        id: "lords_castle", name: "Lord's Castle",
        description: "Square large castle with an inner keep",
        category: "large", width: 16, depth: 16,
        specs: rectCastle({
            w: 16, d: 16, corners: [s2, r2, s2, r2],
            southGateIdx: 1,
            courtyardTowers: [
                { cx: 7, cz: 5, type: "Square", blocks: 3, cap: "Grand", roof: false },
            ],
            houses: [[3, 3], [11, 3], [3, 9], [11, 9], [5, 7]],
            stairs: [[5, 1, PI], [9, 13, 0]],
        })
    },
    {
        id: "dukes_fortress", name: "Duke's Fortress",
        description: "Wide fortress with front and back gates",
        category: "large", width: 20, depth: 16,
        specs: rectCastle({
            w: 20, d: 16, corners: [r3, s3, r3, s3],
            southGateIdx: 2, northGateIdx: 2,
            courtyardTowers: [
                { cx: 9, cz: 5, type: "Round", blocks: 2, cap: "Grand", roof: false },
            ],
            houses: [[3, 3], [5, 5], [9, 9], [13, 3], [15, 5]],
            stairs: [[7, 1, PI], [13, 13, 0]],
        })
    },
    {
        id: "royal_keep", name: "Royal Keep",
        description: "Majestic castle with nested walls and a dominant keep",
        category: "large", width: 20, depth: 16,
        specs: [
            ...rectCastle({
                w: 20, d: 16, corners: [r2, r2, r2, r2],
                southGateIdx: 2, northGateIdx: 2,
                houses: [[4, 2], [14, 2], [2, 12], [16, 12]],
                stairs: [[7, 1], [11, 1]]
            }),
            ...shift(rectCastle({
                w: 12, d: 8, corners: [s3, s3, s3, s3],
                southGateIdx: 1,
                courtyardTowers: [
                    { cx: 5, cz: 3, type: "Round", blocks: 3, cap: "Grand", roof: false }
                ],
                stairs: [[5, 1]]
            }), 4, 4)
        ]
    },
    {
        id: "crown_castle", name: "Crown Castle",
        description: "Grand square castle with an inner keep layered section",
        category: "large", width: 20, depth: 20,
        specs: [
            ...rectCastle({
                w: 20, d: 20, corners: [s2, r2, s2, r2],
                southGateIdx: 2, northGateIdx: 2,
                houses: [[4, 2], [14, 2], [2, 10], [16, 10], [4, 16], [14, 16]],
                stairs: [[7, 1], [11, 1]]
            }),
            ...shift(rectCastle({
                w: 12, d: 12, corners: [s3, r3, s3, r3],
                southGateIdx: 1,
                courtyardTowers: [
                    { cx: 5, cz: 5, type: "Round", blocks: 3, cap: "Grand", roof: false },
                ],
                stairs: [[5, 1]]
            }), 4, 4)
        ]
    },

    // ========== GRAND ==========
    {
        id: "grand_citadel", name: "Grand Citadel",
        description: "Massive citadel with an elevated inner keep",
        category: "grand", width: 24, depth: 20,
        specs: [
            ...rectCastle({
                w: 24, d: 20, corners: [r2, s2, r2, s2],
                southGateIdx: 2, northGateIdx: 2,
                houses: [[4, 2], [18, 2], [2, 10], [20, 10], [4, 16], [18, 16]],
                stairs: [[7, 1], [15, 1]]
            }),
            ...shift(rectCastle({
                w: 16, d: 12, corners: [r4, s4, r4, s4],
                southGateIdx: 1,
                courtyardTowers: [
                    { cx: 7, cz: 5, type: "Square", blocks: 3, cap: "Grand", roof: false }
                ],
                houses: [[4, 2], [10, 2]],
                stairs: [[5, 1], [9, 1]]
            }), 4, 4)
        ]
    },
    {
        id: "imperial_fortress", name: "Imperial Fortress",
        description: "Largest square layout with 3 concentric defense layers",
        category: "grand", width: 24, depth: 24,
        specs: [
            ...rectCastle({
                w: 24, d: 24, corners: [s2, s2, s2, s2],
                southGateIdx: 2, northGateIdx: 2, eastGateIdx: 2, westGateIdx: 2,
                houses: [[4, 2], [18, 2], [2, 12], [20, 12], [4, 20], [18, 20]],
                stairs: [[9, 1], [13, 1]]
            }),
            ...shift(rectCastle({
                w: 16, d: 16, corners: [r3, r3, r3, r3],
                southGateIdx: 1, northGateIdx: 1,
                houses: [[2, 2], [12, 2], [2, 12], [12, 12]],
                stairs: [[5, 1], [9, 1]]
            }), 4, 4),
            ...shift(rectCastle({
                w: 8, d: 8, corners: [s4, s4, s4, s4],
                southGateIdx: 0,
                courtyardTowers: [
                    { cx: 3, cz: 3, type: "Square", blocks: 5, cap: "Grand", roof: false }
                ],
                stairs: [[3, 1]]
            }), 8, 8)
        ]
    },
    {
        id: "fortified_monolith", name: "Fortified Monolith",
        description: "Extremely tall towers with layered courtyard keeps",
        category: "grand", width: 28, depth: 24,
        specs: [
            ...rectCastle({
                w: 28, d: 24, corners: [r3, r3, r3, r3],
                southGateIdx: 3, northGateIdx: 3, eastGateIdx: 2,
                houses: [[4, 2], [22, 2], [2, 12], [24, 12], [4, 20], [22, 20]],
                stairs: [[9, 1], [17, 1]]
            }),
            ...shift(rectCastle({
                w: 20, d: 16, corners: [r4, r4, r4, r4],
                southGateIdx: 2, northGateIdx: 2,
                courtyardTowers: [
                    { cx: 5, cz: 5, type: "Square", blocks: 3, cap: "Grand", roof: false },
                    { cx: 13, cz: 5, type: "Square", blocks: 3, cap: "Grand", roof: false },
                    { cx: 9, cz: 9, type: "Round", blocks: 4, cap: "Grand", roof: false },
                ],
                houses: [[2, 2], [16, 2], [2, 12], [16, 12]],
                stairs: [[7, 1], [11, 1]]
            }), 4, 4)
        ]
    },
    {
        id: "kings_castle", name: "King's Castle",
        description: "The ultimate castle — 3 tiers, every feature, maximum grandeur",
        category: "grand", width: 32, depth: 28,
        specs: [
            ...rectCastle({
                w: 32, d: 28, corners: [r2, r2, r2, r2],
                southGateIdx: 3, northGateIdx: 3, eastGateIdx: 2, westGateIdx: 2,
                houses: [
                    [4, 2], [8, 2], [22, 2], [26, 2],
                    [2, 10], [28, 10], [2, 16], [28, 16],
                    [4, 24], [8, 24], [22, 24], [26, 24]
                ],
                stairs: [[7, 1], [23, 1], [7, 26], [23, 26]]
            }),
            ...shift(rectCastle({
                w: 24, d: 20, corners: [s3, s3, s3, s3],
                southGateIdx: 2, northGateIdx: 2,
                houses: [[2, 2], [20, 2], [2, 16], [20, 16]],
                stairs: [[7, 1], [15, 1]]
            }), 4, 4),
            ...shift(rectCastle({
                w: 16, d: 12, corners: [r4, r4, r4, r4],
                southGateIdx: 1,
                courtyardTowers: [
                    { cx: 7, cz: 5, type: "Square", blocks: 5, cap: "Grand", roof: false }
                ],
                stairs: [[5, 1]]
            }), 8, 8)
        ]
    },
];

// ===================================================================
// Preset Loader — converts specs to PlacedPiece[] with Y stacking
// ===================================================================

export function loadPresetPieces(preset: CastlePreset): PlacedPiece[] {
    const pieces: PlacedPiece[] = [];
    const heightMap = new Map<string, number>();
    const offsetX = (preset.width * GRID_UNIT) / 2;
    const offsetZ = (preset.depth * GRID_UNIT) / 2;

    preset.specs.forEach(([pieceName, cx, cz, rotation], idx) => {
        const def = CASTLE_PIECES[pieceName];
        if (!def) return;

        const rot = rotation || 0;
        const isRotated = Math.abs(rot) === PI / 2 || Math.abs(rot) === (PI * 3) / 2;
        const sizeX = isRotated ? def.gridSize[1] : def.gridSize[0];
        const sizeZ = isRotated ? def.gridSize[0] : def.gridSize[1];

        // Find max height under footprint
        let maxH = 0;
        for (let dx = 0; dx < sizeX; dx++) {
            for (let dz = 0; dz < sizeZ; dz++) {
                const key = `${cx + dx},${cz + dz}`;
                maxH = Math.max(maxH, heightMap.get(key) || 0);
            }
        }

        // Update height map
        const newH = maxH + def.height;
        for (let dx = 0; dx < sizeX; dx++) {
            for (let dz = 0; dz < sizeZ; dz++) {
                heightMap.set(`${cx + dx},${cz + dz}`, newH);
            }
        }

        pieces.push({
            id: `preset_${idx}`,
            pieceName,
            position: [cx * GRID_UNIT - offsetX, maxH, cz * GRID_UNIT - offsetZ],
            rotation: rot,
        });
    });

    return pieces;
}
