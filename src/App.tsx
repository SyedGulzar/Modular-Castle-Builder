import { useState, useEffect, useMemo, useCallback } from "react";
import Scene from "./Scene";
import "./App.css";
import type { GenerationConfig } from "./generator";
import { DEFAULT_CONFIG } from "./generator";
import { DEFAULT_PALETTE, buildMaterials } from "./materials";
import type { MaterialSlot } from "./materials";
import { CASTLE_PRESETS } from "./presets";
import type { CastlePreset } from "./presets";
import { Analytics } from "@vercel/analytics/react";

type TabMode = "presets" | "procedural";

function App() {
  const [pieces, setPieces] = useState<any[]>([]);
  const [showGrid] = useState(true);
  const [activeTab, setActiveTab] = useState<TabMode>("presets");
  const [selectedPreset, setSelectedPreset] = useState<string>(CASTLE_PRESETS[0]?.id || "");
  const [config, setConfig] = useState<GenerationConfig>({
    ...DEFAULT_CONFIG,
    mode: 'objectCount',
    targetPieceCount: 30,
  });

  // Editable piece counts — populated from generation, user can tweak
  const [editedCounts, setEditedCounts] = useState<Record<string, number>>({});

  // Editable material palette
  const [palette, setPalette] = useState<Record<string, MaterialSlot>>({ ...DEFAULT_PALETTE });
  const [, setMatVersion] = useState(0);

  const updateMaterialColor = useCallback((key: string, color: string) => {
    setPalette(prev => {
      const updated = { ...prev, [key]: { ...prev[key], color } };
      buildMaterials(updated);
      setMatVersion(v => v + 1);
      return updated;
    });
  }, []);

  useEffect(() => {
    const handleCastleGenerated = (e: any) => {
      const newPieces = e.detail;
      setPieces(newPieces);
      const counts: Record<string, number> = {};
      newPieces.forEach((p: any) => {
        counts[p.pieceName] = (counts[p.pieceName] || 0) + 1;
      });
      setEditedCounts(counts);
    };
    window.addEventListener("castle-generated", handleCastleGenerated);
    return () => window.removeEventListener("castle-generated", handleCastleGenerated);
  }, []);

  const sortedCounts = useMemo(() => {
    return Object.entries(editedCounts).sort((a, b) => b[1] - a[1]);
  }, [editedCounts]);

  const editedTotal = useMemo(() => {
    return Object.values(editedCounts).reduce((sum, n) => sum + n, 0);
  }, [editedCounts]);

  const updatePieceCount = useCallback((name: string, newCount: number) => {
    const clamped = Math.max(0, Math.floor(newCount));
    setEditedCounts(prev => {
      const updated = { ...prev, [name]: clamped };
      if (clamped === 0) delete updated[name];
      return updated;
    });
  }, []);

  useEffect(() => {
    if (editedTotal > 0 && editedTotal !== config.targetPieceCount) {
      setConfig(prev => ({ ...prev, targetPieceCount: editedTotal }));
    }
  }, [editedTotal]);

  const handleSelectPreset = (preset: CastlePreset) => {
    setSelectedPreset(preset.id);
    window.dispatchEvent(new CustomEvent('load-preset', { detail: preset }));
  };



  // Category labels
  const categoryLabels: Record<string, string> = {
    small: "🏠 Small Castles",
    medium: "🏰 Medium Castles",
    large: "⚔️ Large Castles",
    grand: "👑 Grand Castles",
  };

  // Group presets by category
  const presetsByCategory = useMemo(() => {
    const groups: Record<string, CastlePreset[]> = {};
    CASTLE_PRESETS.forEach(p => {
      if (!groups[p.category]) groups[p.category] = [];
      groups[p.category].push(p);
    });
    return groups;
  }, []);

  // Styles
  const sectionStyle = { padding: "15px 20px", borderBottom: "1px solid #444" };

  const tabStyle = (active: boolean, locked?: boolean) => ({
    flex: 1, padding: "12px 8px", border: "none", cursor: locked ? "not-allowed" : "pointer",
    fontSize: "0.9rem", fontWeight: "bold" as const,
    backgroundColor: active ? "#2F5597" : "#1e1e1e",
    color: active ? "white" : locked ? "#666" : "#bbb",
    transition: "0.2s", borderRadius: "0",
    opacity: locked ? 0.5 : 1,
  });

  return (
    <div style={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ padding: "16px", backgroundColor: "#262626", color: "white", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #111" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <img src="/logo.png" alt="Logo" style={{ width: "32px", height: "32px", borderRadius: "6px" }} />
          <h1 style={{ margin: 0, fontSize: "1.5rem", display: "flex", alignItems: "center", gap: "8px" }}>
            Modular Castle Builder
            <span style={{ fontSize: "0.6rem", padding: "2px 6px", backgroundColor: "#00B0F0", color: "white", borderRadius: "4px", fontWeight: "bold", verticalAlign: "middle" }}>BETA</span>
          </h1>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
        </div>
      </header>
      <main style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left Data Panel — Editable Breakdown */}
        <div style={{ width: "300px", minWidth: "300px", backgroundColor: "#262626", color: "#ececec", borderRight: "1px solid #111", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "20px", borderBottom: "1px solid #444" }}>
            <h2 style={{ margin: 0, color: "#00B0F0", fontSize: "1.4rem" }}>Castle Data</h2>
            <p style={{ margin: "10px 0 0 0", fontSize: "1.1rem" }}>
              Total Objects: <strong style={{ color: "#00B0F0" }}>{editedTotal || pieces.length}</strong>
            </p>
            <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
              <button
                onClick={() => {
                  const preset = CASTLE_PRESETS.find(p => p.id === selectedPreset);
                  const name = preset ? preset.name.replace(/\s+/g, '_') : "castle";
                  window.dispatchEvent(new CustomEvent("export-stl", { detail: name }));
                }}
                style={{
                  flex: 1, padding: "10px 5px",
                  backgroundColor: "#00B0F0", color: "white", border: "none",
                  borderRadius: "4px", fontWeight: "bold", cursor: "pointer",
                  transition: "0.2s", fontSize: "0.85rem"
                }}
              >
                📥 STL
              </button>
              <button
                onClick={() => {
                  const preset = CASTLE_PRESETS.find(p => p.id === selectedPreset);
                  const name = preset ? preset.name.replace(/\s+/g, '_') : "castle";
                  window.dispatchEvent(new CustomEvent("export-3mf", { detail: name }));
                }}
                style={{
                  flex: 1, padding: "10px 5px",
                  backgroundColor: "#2F5597", color: "white", border: "none",
                  borderRadius: "4px", fontWeight: "bold", cursor: "pointer",
                  transition: "0.2s", fontSize: "0.85rem"
                }}
                title="Exports 3MF with full color data for multi-material slicing!"
              >
                🎨 3MF
              </button>
            </div>
            <p style={{ margin: "10px 0 0 0", fontSize: "0.75rem", color: "#888", fontStyle: "italic", lineHeight: "1.4" }}>
              *Note: When splitting the `.stl` file in your slicer, each Gatehouse will separate into 2 distinct objects (the stone gate and the wooden portcullis).
            </p>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: "15px 20px" }}>
            <h3 style={{ margin: "0 0 10px 0", fontSize: "0.95rem", color: "#aaa" }}>
              Object Breakdown
              {activeTab === "procedural" && (
                <span style={{ fontSize: "0.75rem", color: "#666", fontWeight: "normal", marginLeft: "8px" }}>(editable)</span>
              )}
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {sortedCounts.map(([name, count]) => (
                <div key={name} style={{
                  display: "flex", alignItems: "center", gap: "8px",
                  backgroundColor: "#333", padding: "6px 10px", borderRadius: "4px"
                }}>
                  <span style={{ flex: 1, fontSize: "0.8rem", wordBreak: "break-all" }}>{name}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    {activeTab === "procedural" ? (
                      <>
                        <button
                          onClick={() => updatePieceCount(name, count - 1)}
                          style={{
                            width: "24px", height: "24px", border: "none", borderRadius: "3px",
                            backgroundColor: "#555", color: "white", cursor: "pointer", fontSize: "0.9rem",
                            display: "flex", alignItems: "center", justifyContent: "center"
                          }}>−</button>
                        <input type="text" value={count}
                          onChange={e => {
                            const raw = e.target.value.replace(/[^0-9]/g, '');
                            if (raw === '') return;
                            updatePieceCount(name, Number(raw));
                          }}
                          style={{
                            width: "42px", padding: "2px 4px", fontSize: "0.9rem", fontWeight: "bold",
                            backgroundColor: "#222", color: "#00B0F0", border: "1px solid #555",
                            borderRadius: "3px", textAlign: "center" as const, boxSizing: "border-box" as const
                          }} />
                        <button
                          onClick={() => updatePieceCount(name, count + 1)}
                          style={{
                            width: "24px", height: "24px", border: "none", borderRadius: "3px",
                            backgroundColor: "#555", color: "white", cursor: "pointer", fontSize: "0.9rem",
                            display: "flex", alignItems: "center", justifyContent: "center"
                          }}>+</button>
                      </>
                    ) : (
                      <span style={{
                        width: "42px", padding: "2px 4px", fontSize: "0.9rem", fontWeight: "bold",
                        color: "#00B0F0", textAlign: "right"
                      }}>
                        {count}
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {sortedCounts.length === 0 && (
                <div style={{ color: "#777", fontStyle: "italic", padding: "8px 0" }}>
                  Select a preset to see breakdown...
                </div>
              )}
            </div>
          </div>
          <div style={{ padding: "12px", borderTop: "1px solid #444", textAlign: "center" }}>
            <span style={{ fontSize: "0.85rem", color: "#aaa", fontWeight: "bold" }}>By TheGulzar3D</span>
          </div>
        </div>

        {/* 3D Viewport */}
        <div style={{ flex: 1, position: "relative" }}>
          <Scene showGrid={showGrid} />
        </div>

        {/* Right Control Panel with Tabs */}
        <div style={{ width: "320px", minWidth: "320px", backgroundColor: "#262626", color: "#ececec", borderLeft: "1px solid #111", display: "flex", flexDirection: "column" }}>

          {/* Tab Headers */}
          <div style={{ display: "flex", borderBottom: "2px solid #444" }}>
            <button style={tabStyle(activeTab === "presets")} onClick={() => setActiveTab("presets")}>
              🏰 Presets
            </button>
            <button style={tabStyle(activeTab === "procedural", true)} onClick={() => { }}>
              🔧 Procedural
            </button>
          </div>

          {/* Tab Content */}
          <div style={{ flex: 1, overflowY: "auto" }}>

            {activeTab === "presets" && (
              <div>
                {/* Preset Gallery */}
                {(["small", "medium", "large", "grand"] as const).map(cat => (
                  presetsByCategory[cat] && (
                    <div key={cat}>
                      <div style={{
                        padding: "10px 16px", backgroundColor: "#1e2228",
                        fontSize: "0.85rem", fontWeight: "bold", color: "#888",
                        borderBottom: "1px solid #333", position: "sticky" as const, top: 0, zIndex: 1
                      }}>
                        {categoryLabels[cat]}
                      </div>
                      {presetsByCategory[cat].map(preset => (
                        <button
                          key={preset.id}
                          onClick={() => handleSelectPreset(preset)}
                          style={{
                            width: "100%", padding: "12px 16px", border: "none",
                            borderBottom: "1px solid #333", cursor: "pointer",
                            backgroundColor: selectedPreset === preset.id ? "#1a2c42" : "transparent",
                            borderLeft: selectedPreset === preset.id ? "3px solid #2F5597" : "3px solid transparent",
                            textAlign: "left" as const, transition: "0.15s",
                            display: "flex", flexDirection: "column" as const, gap: "4px",
                          }}
                        >
                          <span style={{
                            fontSize: "0.95rem", fontWeight: "bold",
                            color: selectedPreset === preset.id ? "#00B0F0" : "#ddd"
                          }}>
                            {preset.name}
                          </span>
                          <span style={{ fontSize: "0.75rem", color: "#888" }}>
                            {preset.description}
                          </span>
                          <span style={{ fontSize: "0.7rem", color: "#666" }}>
                            {preset.specs.length} pieces · {preset.width * 20}×{preset.depth * 20}mm
                          </span>
                        </button>
                      ))}
                    </div>
                  )
                ))}

                {/* Materials */}
                <div style={sectionStyle}>
                  <h3 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", color: "#ccc" }}>Materials</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {Object.entries(palette).map(([key, slot]) => (
                      <div key={key} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <input
                          type="color" value={slot.color}
                          onChange={e => updateMaterialColor(key, e.target.value)}
                          style={{
                            width: "36px", height: "28px", border: "1px solid #555",
                            borderRadius: "4px", cursor: "pointer", backgroundColor: "transparent", padding: "0"
                          }} />
                        <span style={{ fontSize: "0.82rem", color: "#bbb", flex: 1 }}>{slot.label}</span>
                        <span style={{ fontSize: "0.7rem", color: "#666", fontFamily: "monospace" }}>{slot.color}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "procedural" && (
              <div style={{ padding: "40px 20px", textAlign: "center" }}>
                <div style={{ fontSize: "3rem", marginBottom: "16px" }}>🔒</div>
                <h3 style={{ color: "#ccc", margin: "0 0 8px 0" }}>Procedural Generation</h3>
                <p style={{ color: "#888", fontSize: "0.85rem", lineHeight: "1.5" }}>
                  Advanced procedural castle generation is <strong style={{ color: "#00B0F0" }}>coming soon</strong>.
                </p>
                <p style={{ color: "#666", fontSize: "0.75rem", marginTop: "16px" }}>
                  This feature will allow you to generate infinite unique castles with customizable parameters.
                </p>
              </div>
            )}

          </div>
        </div>

      </main>
      <Analytics />
    </div>
  );
}

export default App;
