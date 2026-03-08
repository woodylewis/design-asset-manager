import React, { useState, useEffect, useRef, useCallback } from "react";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const DEFAULT_HOST    = "localhost";
const DEFAULT_PORT    = "3030";
const DEFAULT_DATASET = "designs";

// RDF namespace for design assets
const DAM_NS = "http://design-asset-manager.local/";

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = `
  @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=DM+Sans:wght@300;400;500&display=swap');

  :root {
    --bg:        #0f0f0f;
    --surface:   #181818;
    --border:    #2a2a2a;
    --accent:    #c8f04a;
    --accent2:   #f04a6e;
    --text:      #e8e8e2;
    --muted:     #6b6b60;
    --mono:      'IBM Plex Mono', monospace;
    --sans:      'DM Sans', sans-serif;
  }

  .dam-root * { box-sizing: border-box; margin: 0; padding: 0; }

  .dam-root {
    font-family: var(--sans);
    background: var(--bg);
    color: var(--text);
    min-height: 100vh;
    display: grid;
    grid-template-rows: auto 1fr;
  }

  /* HEADER */
  .dam-header {
    border-bottom: 1px solid var(--border);
    padding: 18px 32px;
    display: flex;
    align-items: center;
    gap: 24px;
    background: var(--surface);
    flex-wrap: wrap;
  }
  .dam-header-title {
    font-family: var(--mono);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
    white-space: nowrap;
  }
  .dam-header-divider { width: 1px; height: 20px; background: var(--border); flex-shrink: 0; }
  .dam-service-config {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    flex-wrap: wrap;
  }
  .dam-input {
    font-family: var(--mono);
    font-size: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 6px 10px;
    outline: none;
    transition: border-color 0.15s;
  }
  .dam-input:focus { border-color: var(--accent); }
  .dam-input-port    { width: 72px; }
  .dam-input-host    { width: 130px; }
  .dam-input-dataset { width: 110px; }
  .dam-config-label {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
  }
  .dam-status-dot {
    width: 8px; height: 8px;
    border-radius: 50%;
    background: var(--muted);
    transition: background 0.3s;
    flex-shrink: 0;
  }
  .dam-status-dot.ok  { background: var(--accent); box-shadow: 0 0 8px var(--accent); }
  .dam-status-dot.err { background: var(--accent2); box-shadow: 0 0 8px var(--accent2); }
  .dam-status-label { font-family: var(--mono); font-size: 11px; color: var(--muted); white-space: nowrap; }

  /* LAYOUT */
  .dam-body {
    display: grid;
    grid-template-columns: 300px 1fr;
    height: calc(100vh - 61px);
    overflow: hidden;
  }

  /* SIDEBAR */
  .dam-sidebar {
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    background: var(--surface);
    overflow: hidden;
  }
  .dam-sidebar-toolbar {
    padding: 14px 16px;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .dam-btn {
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 8px 14px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    cursor: pointer;
    transition: all 0.15s;
    text-align: left;
  }
  .dam-btn:hover { border-color: var(--accent); color: var(--accent); }
  .dam-btn.primary { border-color: var(--accent); color: var(--accent); }
  .dam-btn.primary:hover { background: var(--accent); color: var(--bg); }
  .dam-btn.danger { border-color: var(--accent2); color: var(--accent2); }
  .dam-btn.danger:hover { background: var(--accent2); color: #fff; }
  .dam-btn:disabled { opacity: 0.35; pointer-events: none; }

  .dam-drop-zone {
    border: 1px dashed var(--border);
    padding: 16px;
    text-align: center;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    cursor: pointer;
    transition: all 0.15s;
    position: relative;
    line-height: 1.6;
  }
  .dam-drop-zone.drag-over { border-color: var(--accent); color: var(--accent); }
  .dam-drop-zone input[type=file] {
    position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%;
  }

  /* ASSET LIST */
  .dam-asset-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px 0;
  }
  .dam-asset-list::-webkit-scrollbar { width: 4px; }
  .dam-asset-list::-webkit-scrollbar-track { background: transparent; }
  .dam-asset-list::-webkit-scrollbar-thumb { background: var(--border); }

  .dam-asset-item {
    padding: 10px 16px;
    cursor: pointer;
    border-left: 2px solid transparent;
    transition: all 0.1s;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .dam-asset-item:hover { background: rgba(200,240,74,0.04); }
  .dam-asset-item.active { border-left-color: var(--accent); background: rgba(200,240,74,0.06); }
  .dam-asset-icon {
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 600;
    padding: 2px 5px;
    border: 1px solid var(--border);
    color: var(--muted);
    min-width: 32px;
    text-align: center;
    flex-shrink: 0;
  }
  .dam-asset-icon.html { border-color: #e8884a; color: #e8884a; }
  .dam-asset-icon.css  { border-color: #4a8ee8; color: #4a8ee8; }
  .dam-asset-icon.js   { border-color: #f0c94a; color: #f0c94a; }
  .dam-asset-name {
    font-family: var(--mono);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 1;
  }
  .dam-asset-size { font-family: var(--mono); font-size: 10px; color: var(--muted); flex-shrink: 0; }

  .dam-empty-state {
    padding: 32px 16px;
    text-align: center;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    line-height: 1.8;
  }

  /* MAIN PANEL */
  .dam-main {
    display: grid;
    grid-template-rows: auto 1fr;
    overflow: hidden;
  }
  .dam-main-toolbar {
    border-bottom: 1px solid var(--border);
    padding: 10px 20px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--surface);
  }
  .dam-asset-title {
    font-family: var(--mono);
    font-size: 13px;
    color: var(--accent);
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dam-asset-title.placeholder { color: var(--muted); }
  .dam-tab-group { display: flex; border: 1px solid var(--border); }
  .dam-tab {
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 6px 14px;
    border: none;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    transition: all 0.15s;
  }
  .dam-tab:not(:last-child) { border-right: 1px solid var(--border); }
  .dam-tab.active { background: var(--accent); color: var(--bg); }
  .dam-tab:hover:not(.active) { color: var(--text); }

  /* PREVIEW */
  .dam-preview-pane {
    display: grid;
    grid-template-rows: 1fr;
    overflow: hidden;
    position: relative;
  }
  .dam-iframe {
    width: 100%;
    height: 100%;
    border: none;
    background: #fff;
  }
  .dam-no-selection {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
    flex-direction: column;
    gap: 12px;
  }
  .dam-no-selection-icon { font-size: 40px; opacity: 0.15; line-height: 1; }

  /* SOURCE VIEW */
  .dam-source-pane { overflow: auto; height: 100%; position: relative; }
  .dam-source-pane::-webkit-scrollbar { width: 6px; height: 6px; }
  .dam-source-pane::-webkit-scrollbar-thumb { background: var(--border); }
  .dam-code-block {
    font-family: var(--mono);
    font-size: 12px;
    line-height: 1.7;
    color: #c9d1d9;
    background: #0d1117;
    padding: 24px 28px;
    min-height: 100%;
    white-space: pre;
    tab-size: 2;
  }

  /* TOAST */
  .dam-toast-container {
    position: fixed; bottom: 24px; right: 24px;
    display: flex; flex-direction: column; gap: 8px;
    z-index: 9999; pointer-events: none;
  }
  .dam-toast {
    font-family: var(--mono); font-size: 12px;
    padding: 10px 16px;
    border: 1px solid var(--border);
    background: var(--surface); color: var(--text);
    animation: slideIn 0.2s ease;
    min-width: 220px; display: flex; align-items: center; gap: 10px;
  }
  .dam-toast.success { border-color: var(--accent); }
  .dam-toast.error   { border-color: var(--accent2); }
  .dam-toast-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .dam-toast.success .dam-toast-dot { background: var(--accent); }
  .dam-toast.error   .dam-toast-dot { background: var(--accent2); }

  @keyframes slideIn {
    from { opacity: 0; transform: translateX(12px); }
    to   { opacity: 1; transform: translateX(0); }
  }
  .dam-loading {
    display: inline-block; width: 8px; height: 8px;
    border: 1px solid var(--muted); border-top-color: var(--accent);
    border-radius: 50%; animation: spin 0.6s linear infinite;
    margin-right: 6px; vertical-align: middle;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
`;

// ─── UTILITIES ───────────────────────────────────────────────────────────────
function fileExt(name) {
  return (name || "").split(".").pop().toLowerCase();
}
function formatBytes(b) {
  if (!b) return "—";
  if (b < 1024) return `${b}B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)}K`;
  return `${(b / 1048576).toFixed(1)}M`;
}
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsText(file);
  });
}
// Escape a string for safe embedding inside a SPARQL double-quoted literal
function sparqlEscape(str) {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g,  '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

// ─── TOAST ───────────────────────────────────────────────────────────────────
function useToast() {
  const [toasts, setToasts] = useState([]);
  const add = useCallback((msg, type = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return { toasts, add };
}

// ─── FUSEKI CLIENT HOOK ───────────────────────────────────────────────────────
//
// RDF data model:
//   Each design asset is stored in its own named graph:
//     GRAPH <http://design-asset-manager.local/asset/{uuid}> { ... }
//
//   Within that graph, a single subject holds all properties:
//     <dam:asset/{uuid}>
//       dam:fileName  "index.html" ;
//       dam:fileExt   "html" ;
//       dam:fileSize  4096 ;        ← bytes as xsd:integer literal
//       dam:createdAt 1741000000000 ; ← Unix ms as integer literal
//       dam:content   "<!DOCTYPE html>..." .
//
//   Using named graphs per asset means DROP GRAPH cleanly removes everything,
//   and SELECT across graphs is straightforward.

function useFuseki(host, port, dataset) {
  const queryUrl  = `http://${host}:${port}/${dataset}/query`;
  const updateUrl = `http://${host}:${port}/${dataset}/update`;

  // Lightweight ASK to verify connectivity
  const ping = useCallback(async () => {
    try {
      const res = await fetch(queryUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/sparql-query",
          "Accept": "application/sparql-results+json",
        },
        body: "ASK {}",
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, [queryUrl]);

  // SELECT metadata for all assets — content is excluded for performance
  const listAssets = useCallback(async () => {
    const sparql = `
      PREFIX dam: <${DAM_NS}>
      SELECT ?g ?fileName ?ext ?size ?createdAt WHERE {
        GRAPH ?g {
          ?asset dam:fileName  ?fileName ;
                 dam:fileExt   ?ext ;
                 dam:fileSize  ?size ;
                 dam:createdAt ?createdAt .
        }
      }
      ORDER BY DESC(?createdAt)
    `;
    const res = await fetch(queryUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/sparql-query",
        "Accept": "application/sparql-results+json",
      },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki SELECT failed: ${res.status}`);
    const json = await res.json();
    return json.results.bindings.map((b) => ({
      id:        b.g.value.replace(`${DAM_NS}asset/`, ""),
      name:      b.fileName.value,
      ext:       b.ext.value,
      size:      parseInt(b.size.value, 10),
      createdAt: parseInt(b.createdAt.value, 10),
    }));
  }, [queryUrl]);

  // SELECT the full content literal for one asset
  const getContent = useCallback(async (id) => {
    const sparql = `
      PREFIX dam: <${DAM_NS}>
      SELECT ?content WHERE {
        GRAPH <${DAM_NS}asset/${id}> {
          ?asset dam:content ?content .
        }
      }
    `;
    const res = await fetch(queryUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/sparql-query",
        "Accept": "application/sparql-results+json",
      },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki SELECT failed: ${res.status}`);
    const json = await res.json();
    if (!json.results.bindings.length) throw new Error("Asset not found in Fuseki");
    return json.results.bindings[0].content.value;
  }, [queryUrl]);

  // INSERT DATA into a new named graph
  const insertAsset = useCallback(async ({ id, fileName, ext, content }) => {
    const size      = new Blob([content]).size;
    const createdAt = Date.now();
    const graphUri  = `${DAM_NS}asset/${id}`;

    const sparql = `
      PREFIX dam: <${DAM_NS}>
      INSERT DATA {
        GRAPH <${graphUri}> {
          <${graphUri}>
            dam:fileName  "${sparqlEscape(fileName)}" ;
            dam:fileExt   "${ext}" ;
            dam:fileSize  ${size} ;
            dam:createdAt ${createdAt} ;
            dam:content   "${sparqlEscape(content)}" .
        }
      }
    `;
    const res = await fetch(updateUrl, {
      method: "POST",
      headers: { "Content-Type": "application/sparql-update" },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki INSERT failed: ${res.status}`);
    return { id, name: fileName, ext, size, createdAt };
  }, [updateUrl]);

  // DELETE…INSERT to replace content + update size
  const updateContent = useCallback(async (id, newContent) => {
    const graphUri = `${DAM_NS}asset/${id}`;
    const newSize  = new Blob([newContent]).size;
    const sparql = `
      PREFIX dam: <${DAM_NS}>
      WITH <${graphUri}>
      DELETE { ?a dam:content ?old ; dam:fileSize ?oldSz . }
      INSERT { ?a dam:content "${sparqlEscape(newContent)}" ; dam:fileSize ${newSize} . }
      WHERE  { ?a dam:content ?old ; dam:fileSize ?oldSz . }
    `;
    const res = await fetch(updateUrl, {
      method: "POST",
      headers: { "Content-Type": "application/sparql-update" },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki UPDATE failed: ${res.status}`);
  }, [updateUrl]);

  // DROP the named graph — removes all triples for this asset in one operation
  const deleteAsset = useCallback(async (id) => {
    const sparql = `DROP GRAPH <${DAM_NS}asset/${id}>`;
    const res = await fetch(updateUrl, {
      method: "POST",
      headers: { "Content-Type": "application/sparql-update" },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki DROP failed: ${res.status}`);
  }, [updateUrl]);

  return { ping, listAssets, getContent, insertAsset, updateContent, deleteAsset };
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
export default function DesignAssetManager() {
  const [host,    setHost]    = useState(DEFAULT_HOST);
  const [port,    setPort]    = useState(DEFAULT_PORT);
  const [dataset, setDataset] = useState(DEFAULT_DATASET);

  const [fusekiStatus, setFusekiStatus] = useState("unknown");
  const [assets,   setAssets]   = useState([]);
  const [selected, setSelected] = useState(null);
  const [view,     setView]     = useState("preview");
  const [dragOver, setDragOver] = useState(false);
  const [loading,  setLoading]  = useState(false);

  const iframeRef = useRef(null);
  const { toasts, add: toast } = useToast();
  const fuseki = useFuseki(host, port, dataset);

  // ── Health check ────────────────────────────────────────────────────────────
  const checkHealth = useCallback(async () => {
    const ok = await fuseki.ping();
    setFusekiStatus(ok ? "ok" : "err");
  }, [fuseki]);

  useEffect(() => {
    checkHealth();
    const id = setInterval(checkHealth, 10000);
    return () => clearInterval(id);
  }, [checkHealth]);

  // ── Fetch asset list ─────────────────────────────────────────────────────────
  const fetchAssets = useCallback(async () => {
    if (fusekiStatus !== "ok") return;
    try {
      setAssets(await fuseki.listAssets());
    } catch (e) {
      toast(`Failed to load assets: ${e.message}`, "error");
    }
  }, [fuseki, fusekiStatus, toast]);

  useEffect(() => { fetchAssets(); }, [fetchAssets]);

  // ── Upload files ─────────────────────────────────────────────────────────────
  const uploadFiles = useCallback(async (files) => {
    if (!files.length) return;
    setLoading(true);
    let stored = 0;
    for (const file of files) {
      const ext = fileExt(file.name);
      if (!["html", "css", "js"].includes(ext)) {
        toast(`Skipped ${file.name} — only HTML, CSS, JS allowed`, "error");
        continue;
      }
      try {
        const content = await readFileAsText(file);
        await fuseki.insertAsset({ id: uuid(), fileName: file.name, ext, content });
        stored++;
      } catch (e) {
        toast(`Failed to store ${file.name}: ${e.message}`, "error");
      }
    }
    if (stored > 0) {
      toast(`Stored ${stored} file${stored > 1 ? "s" : ""} in Fuseki`);
      await fetchAssets();
    }
    setLoading(false);
  }, [fuseki, fetchAssets, toast]);

  // ── Select asset ─────────────────────────────────────────────────────────────
  const selectAsset = useCallback(async (asset) => {
    try {
      const content = await fuseki.getContent(asset.id);
      setSelected({ ...asset, content });
      setView("preview");
    } catch (e) {
      toast(`Failed to load asset: ${e.message}`, "error");
    }
  }, [fuseki, toast]);

  // ── Delete asset ─────────────────────────────────────────────────────────────
  const handleDelete = useCallback(async (id) => {
    try {
      await fuseki.deleteAsset(id);
      toast("Asset deleted from Fuseki");
      if (selected?.id === id) setSelected(null);
      await fetchAssets();
    } catch (e) {
      toast(`Delete failed: ${e.message}`, "error");
    }
  }, [fuseki, selected, fetchAssets, toast]);

  // ── Download via Blob URL — no server needed ──────────────────────────────
  const handleDownload = useCallback(() => {
    if (!selected) return;
    const mimeMap = { html: "text/html", css: "text/css", js: "application/javascript" };
    const blob    = new Blob([selected.content], { type: mimeMap[fileExt(selected.name)] || "text/plain" });
    const url     = URL.createObjectURL(blob);
    const a       = document.createElement("a");
    a.href        = url;
    a.download    = selected.name;
    a.click();
    URL.revokeObjectURL(url);
  }, [selected]);

  // ── Drag & drop ──────────────────────────────────────────────────────────────
  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    uploadFiles(Array.from(e.dataTransfer.files));
  }, [uploadFiles]);

  // ── iframe srcdoc — embed permissive CSP so preview renders freely ───────
  const previewSrc = useCallback(() => {
    if (!selected) return "";
    const csp = `<meta http-equiv="Content-Security-Policy" content="default-src * 'unsafe-inline' 'unsafe-eval' data: blob:">`;
    const ext  = fileExt(selected.name);
    if (ext === "html") return `${csp}\n${selected.content}`;
    if (ext === "css")  return `${csp}<style>${selected.content}</style><div style="padding:24px;font-family:sans-serif;color:#555;font-size:13px">CSS preview — pair with an HTML asset to render visually.</div>`;
    if (ext === "js")   return `${csp}<script>${selected.content}<\/script><div style="padding:24px;font-family:monospace;color:#555;font-size:13px">JS loaded — open browser console to inspect output.</div>`;
    return "";
  }, [selected]);

  const statusLabel = {
    ok:      `fuseki connected  ·  ${host}:${port}/${dataset}`,
    err:     "fuseki unreachable",
    unknown: "checking…",
  }[fusekiStatus];

  return (
    <>
      <style>{styles}</style>
      <div className="dam-root">

        {/* HEADER */}
        <header className="dam-header">
          <span className="dam-header-title">Design Asset Manager</span>
          <div className="dam-header-divider" />

          <div className="dam-service-config">
            <span className="dam-config-label">HOST</span>
            <input className="dam-input dam-input-host" value={host}
              onChange={(e) => setHost(e.target.value)} onBlur={checkHealth} />

            <span className="dam-config-label">PORT</span>
            <input className="dam-input dam-input-port" value={port} type="number"
              onChange={(e) => setPort(e.target.value)} onBlur={checkHealth} />

            <span className="dam-config-label">DATASET</span>
            <input className="dam-input dam-input-dataset" value={dataset}
              onChange={(e) => setDataset(e.target.value)} onBlur={checkHealth} />

            <button className="dam-btn" onClick={checkHealth} style={{ padding: "6px 12px" }}>
              PING
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div className={`dam-status-dot ${fusekiStatus}`} />
            <span className="dam-status-label">{statusLabel}</span>
          </div>
        </header>

        {/* BODY */}
        <div className="dam-body">

          {/* SIDEBAR */}
          <aside className="dam-sidebar">
            <div className="dam-sidebar-toolbar">
              <div
                className={`dam-drop-zone ${dragOver ? "drag-over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
              >
                {loading
                  ? <><span className="dam-loading" />Storing in Fuseki…</>
                  : <>Drop HTML / CSS / JS here<br />or click to browse</>
                }
                <input type="file" multiple accept=".html,.css,.js"
                  onChange={(e) => uploadFiles(Array.from(e.target.files))} />
              </div>
              <button className="dam-btn" onClick={fetchAssets} disabled={fusekiStatus !== "ok"}>
                ↻ Refresh list
              </button>
            </div>

            <div className="dam-asset-list">
              {assets.length === 0 ? (
                <div className="dam-empty-state">
                  {fusekiStatus === "err"
                    ? <>Cannot reach Fuseki.<br />Check host / port / dataset.</>
                    : <>No assets yet.<br />Upload files above.</>
                  }
                </div>
              ) : (
                assets.map((a) => (
                  <div key={a.id}
                    className={`dam-asset-item ${selected?.id === a.id ? "active" : ""}`}
                    onClick={() => selectAsset(a)}
                  >
                    <span className={`dam-asset-icon ${a.ext}`}>{a.ext.toUpperCase()}</span>
                    <span className="dam-asset-name" title={a.name}>{a.name}</span>
                    <span className="dam-asset-size">{formatBytes(a.size)}</span>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* MAIN */}
          <main className="dam-main">
            <div className="dam-main-toolbar">
              <span className={`dam-asset-title ${selected ? "" : "placeholder"}`}>
                {selected ? selected.name : "— no file selected —"}
              </span>
              {selected && (
                <>
                  <div className="dam-tab-group">
                    <button className={`dam-tab ${view === "preview" ? "active" : ""}`}
                      onClick={() => setView("preview")}>Preview</button>
                    <button className={`dam-tab ${view === "source" ? "active" : ""}`}
                      onClick={() => setView("source")}>Source</button>
                  </div>
                  <button className="dam-btn danger"
                    onClick={() => handleDelete(selected.id)}
                    style={{ padding: "6px 12px" }}>
                    Delete
                  </button>
                  <button className="dam-btn primary"
                    onClick={handleDownload}
                    style={{ padding: "6px 12px" }}>
                    ↓ Download
                  </button>
                </>
              )}
            </div>

            <div className="dam-preview-pane">
              {!selected ? (
                <div className="dam-no-selection">
                  <div className="dam-no-selection-icon">⬡</div>
                  <span>Select a design asset from the sidebar</span>
                </div>
              ) : view === "preview" ? (
                <iframe ref={iframeRef} className="dam-iframe"
                  sandbox="allow-scripts"
                  srcDoc={previewSrc()}
                  title={`Preview: ${selected.name}`} />
              ) : (
                <div className="dam-source-pane">
                  <pre className="dam-code-block">{selected.content}</pre>
                </div>
              )}
            </div>
          </main>
        </div>

        {/* TOAST */}
        <div className="dam-toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`dam-toast ${t.type}`}>
              <div className="dam-toast-dot" />
              {t.msg}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
