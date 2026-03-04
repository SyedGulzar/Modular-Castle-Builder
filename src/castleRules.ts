export interface PieceDef {
  name: string;
  gridSize: [number, number]; // [x, z] where 1 unit = 20mm
  height: number; // in mm
  shape: "square" | "round" | "wall" | "accessory" | "roof" | "child";
  topPeg: boolean; // can things stack on top?
  bottomHole: boolean; // can this stack on something else?
  hasWalkway?: boolean; // can stairs attach to the inner side?
  walkwayHeight?: number; // height at which stairs attach
}

export const CASTLE_PIECES: Record<string, PieceDef> = {
  // --- BLOCKS (40x40) ---
  "Block_Square_Solid": { name: "Block_Square_Solid", gridSize: [2, 2], height: 40, shape: "square", topPeg: true, bottomHole: true },
  "Block_Square_Window": { name: "Block_Square_Window", gridSize: [2, 2], height: 40, shape: "square", topPeg: true, bottomHole: true },
  "Block_Round_Solid": { name: "Block_Round_Solid", gridSize: [2, 2], height: 40, shape: "round", topPeg: true, bottomHole: true },
  "Block_Round_Window": { name: "Block_Round_Window", gridSize: [2, 2], height: 40, shape: "round", topPeg: true, bottomHole: true },
  "Block_House": { name: "Block_House", gridSize: [2, 2], height: 40, shape: "square", topPeg: false, bottomHole: true },

  // --- TOWERS (40x40 Mid, 60x60 Terminal) ---
  "Tower_Square_Small": { name: "Tower_Square_Small", gridSize: [2, 2], height: 40, shape: "square", topPeg: true, bottomHole: true },
  "Tower_Round_Small": { name: "Tower_Round_Small", gridSize: [2, 2], height: 40, shape: "round", topPeg: true, bottomHole: true },
  // Grand towers are 60x60. They sit on a 40x40 peg so they effectively use a 2x2 grid base but overhang visually.
  // We'll treat their collision as 3x3 if on ground, or 2x2 if stacked. Let's use 2x2 for base logic to allow stacking on 40x40.
  "Tower_Square_Grand": { name: "Tower_Square_Grand", gridSize: [2, 2], height: 60, shape: "square", topPeg: false, bottomHole: true },
  "Tower_Round_Grand": { name: "Tower_Round_Grand", gridSize: [2, 2], height: 60, shape: "round", topPeg: false, bottomHole: true },

  // --- WALLS (80x20) ---
  "Wall_Standard": { name: "Wall_Standard", gridSize: [4, 1], height: 50, shape: "wall", topPeg: true, bottomHole: true, hasWalkway: true, walkwayHeight: 35 },
  "Wall_Gatehouse": { name: "Wall_Gatehouse", gridSize: [4, 1], height: 50, shape: "wall", topPeg: true, bottomHole: true, hasWalkway: true, walkwayHeight: 35 },

  // --- ROOFS (40x40 Base) ---
  "Roof_Square_Pyramid": { name: "Roof_Square_Pyramid", gridSize: [2, 2], height: 35, shape: "roof", topPeg: false, bottomHole: true },
  "Roof_Round_Cone": { name: "Roof_Round_Cone", gridSize: [2, 2], height: 35, shape: "roof", topPeg: false, bottomHole: true },

  // --- ACCESSORIES ---
  "Accessory_Staircase": { name: "Accessory_Staircase", gridSize: [2, 1], height: 35, shape: "accessory", topPeg: false, bottomHole: true }
};

// Layout grid logic constants
export const GRID_UNIT = 20; // 1 Grid cell = 20mm
