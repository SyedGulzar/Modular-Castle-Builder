import { useState, useEffect, useMemo } from "react";
import Scene from "./Scene";
import "./App.css";
import type { GenerationConfig } from "./generator";
import { DEFAULT_CONFIG } from "./generator";

function App() {
  const [pieces, setPieces] = useState<any[]>([]);
  const [showGrid, setShowGrid] = useState(true);
  const [config, setConfig] = useState<GenerationConfig>({
    ...DEFAULT_CONFIG,
    mode: 'objectCount',
    targetPieceCount: 30,
  });

  useEffect(() => {
    const handleCastleGenerated = (e: any) => setPieces(e.detail);
    window.addEventListener("castle-generated", handleCastleGenerated);
    return () => window.removeEventListener("castle-generated", handleCastleGenerated);
  }, []);

  const pieceStats = useMemo(() => {
    const counts: Record<string, number> = {};
    pieces.forEach(p => {
      counts[p.pieceName] = (counts[p.pieceName] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [pieces]);

  const handleGenerate = () => {
    window.dispatchEvent(new CustomEvent('generate-castle', { detail: { ...config, mode: 'objectCount' } }));
  };

  const updateConfig = (key: keyof GenerationConfig, value: number) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  // Styles
  const labelStyle = { fontSize: "0.85rem", color: "#aaa", marginBottom: "4px", display: "block" as const };
  const inputStyle = {
    width: "100%", padding: "8px 10px", fontSize: "1rem", backgroundColor: "#333",
    color: "#fff", border: "1px solid #555", borderRadius: "4px", boxSizing: "border-box" as const
  };
  const sectionStyle = { padding: "15px 20px", borderBottom: "1px solid #444" };

  return (
    <div style={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ padding: "16px", backgroundColor: "#333", color: "white", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "4px solid #222" }}>
        <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Modular Castle Builder</h1>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            onClick={() => setShowGrid(!showGrid)}
            style={{ padding: "10px 20px", fontSize: "1.1rem", cursor: "pointer", backgroundColor: showGrid ? "#4caf50" : "#777", color: "white", border: "none", borderRadius: "4px", fontWeight: "bold", transition: "0.2s" }}>
            {showGrid ? "Hide Grid" : "Show Grid"}
          </button>
          <button
            onClick={handleGenerate}
            style={{ padding: "10px 20px", fontSize: "1.1rem", cursor: "pointer", backgroundColor: "#ff5722", color: "white", border: "none", borderRadius: "4px", fontWeight: "bold" }}>
            Generate New Castle
          </button>
        </div>
      </header>
      <main style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left Data Panel */}
        <div style={{ width: "280px", minWidth: "280px", backgroundColor: "#282c34", color: "#ececec", borderRight: "1px solid #111", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "20px", borderBottom: "1px solid #444" }}>
            <h2 style={{ margin: 0, color: "#ff5722", fontSize: "1.4rem" }}>Castle Data</h2>
            <p style={{ margin: "10px 0 0 0", fontSize: "1.1rem" }}>Total Objects: <strong>{pieces.length}</strong></p>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: "15px 20px" }}>
            <h3 style={{ margin: "0 0 10px 0", fontSize: "0.95rem", color: "#aaa" }}>Object Breakdown</h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
              {pieceStats.map(([name, count]) => (
                <li key={name} style={{ display: "flex", justifyContent: "space-between", backgroundColor: "#333", padding: "8px 12px", borderRadius: "4px" }}>
                  <span style={{ fontSize: "0.85rem", wordBreak: "break-all", paddingRight: "8px" }}>{name}</span>
                  <span style={{ fontWeight: "bold", color: "#ff5722", whiteSpace: "nowrap" }}>x{count}</span>
                </li>
              ))}
              {pieceStats.length === 0 && <li style={{ color: "#777", fontStyle: "italic" }}>Generating castle...</li>}
            </ul>
          </div>
        </div>

        {/* 3D Viewport */}
        <div style={{ flex: 1, position: "relative" }}>
          <Scene showGrid={showGrid} />
        </div>

        {/* Right Control Panel */}
        <div style={{ width: "280px", minWidth: "280px", backgroundColor: "#282c34", color: "#ececec", borderLeft: "1px solid #111", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "20px", borderBottom: "1px solid #444" }}>
            <h2 style={{ margin: 0, color: "#4caf50", fontSize: "1.4rem" }}>Control Panel</h2>
          </div>

          <div style={{ flex: 1, overflowY: "auto" }}>
            {/* Target Piece Count */}
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Target Pieces</h3>
              <div>
                <label style={labelStyle}>Total Objects ({config.targetPieceCount})</label>
                <input type="range" min={15} max={120} step={1} value={config.targetPieceCount}
                  onChange={e => updateConfig("targetPieceCount", Number(e.target.value))}
                  style={{ width: "100%", accentColor: "#4caf50", marginBottom: "8px" }} />
                <input type="number" min={15} max={200} value={config.targetPieceCount}
                  onChange={e => updateConfig("targetPieceCount", Math.max(15, Number(e.target.value)))}
                  style={inputStyle} />
              </div>
            </div>

            {/* Gate Towers Toggle */}
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Gate Towers</h3>
              <button
                onClick={() => setConfig(prev => ({ ...prev, gateTowers: !prev.gateTowers }))}
                style={{
                  width: "100%", padding: "10px", border: "none", borderRadius: "4px",
                  cursor: "pointer", fontSize: "0.9rem", fontWeight: "bold",
                  backgroundColor: config.gateTowers ? "#4caf50" : "#555", color: "white",
                  transition: "0.2s"
                }}>
                {config.gateTowers ? "✓ Gate Towers ON" : "Gate Towers OFF"}
              </button>
              <p style={{ margin: "8px 0 0", fontSize: "0.75rem", color: "#888" }}>
                Adds flanking towers beside each gatehouse
              </p>
            </div>

            {/* Mid-Wall Towers Toggle */}
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Mid-Wall Towers</h3>
              <button
                onClick={() => setConfig(prev => ({ ...prev, midWallTowers: !prev.midWallTowers }))}
                style={{
                  width: "100%", padding: "10px", border: "none", borderRadius: "4px",
                  cursor: "pointer", fontSize: "0.9rem", fontWeight: "bold",
                  backgroundColor: config.midWallTowers ? "#4caf50" : "#555", color: "white",
                  transition: "0.2s"
                }}>
                {config.midWallTowers ? "✓ Mid-Wall Towers ON" : "Mid-Wall Towers OFF"}
              </button>
              <p style={{ margin: "8px 0 0", fontSize: "0.75rem", color: "#888" }}>
                Towers along long walls with min 1-wall spacing
              </p>
            </div>
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Corner Towers</h3>
              <div style={{ marginBottom: "12px" }}>
                <label style={labelStyle}>Min Base Blocks</label>
                <input type="number" min={1} max={5} value={config.towerMinBlocks}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateConfig("towerMinBlocks", val);
                    if (val > config.towerMaxBlocks) updateConfig("towerMaxBlocks", val);
                  }}
                  style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Max Base Blocks</label>
                <input type="number" min={1} max={5} value={config.towerMaxBlocks}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateConfig("towerMaxBlocks", val);
                    if (val < config.towerMinBlocks) updateConfig("towerMinBlocks", val);
                  }}
                  style={inputStyle} />
              </div>
            </div>

            {/* Staircases */}
            <div style={sectionStyle}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Staircases</h3>
              <div>
                <label style={labelStyle}>Max Staircases (1 per wall)</label>
                <input type="number" min={0} max={3} value={config.maxStaircases}
                  onChange={e => updateConfig("maxStaircases", Number(e.target.value))}
                  style={inputStyle} />
              </div>
            </div>
          </div>

          {/* Generate Button at bottom of control panel */}
          <div style={{ padding: "15px 20px", borderTop: "1px solid #444" }}>
            <button onClick={handleGenerate}
              style={{ width: "100%", padding: "12px", fontSize: "1rem", cursor: "pointer", backgroundColor: "#ff5722", color: "white", border: "none", borderRadius: "4px", fontWeight: "bold" }}>
              Generate Castle
            </button>
          </div>
        </div>

      </main>
    </div>
  );
}

export default App;
