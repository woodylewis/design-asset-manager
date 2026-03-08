import React, { useState, useEffect, useRef, useCallback } from "react";
import { EditorView, basicSetup } from "codemirror";
import { EditorState }           from "@codemirror/state";
import { html }                  from "@codemirror/lang-html";
import { css }                   from "@codemirror/lang-css";
import { javascript }            from "@codemirror/lang-javascript";
import { oneDark }               from "@codemirror/theme-one-dark";
import "./DesignAssetManager.css";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const DEFAULT_HOST    = "localhost";
const DEFAULT_PORT    = "3030";
const DEFAULT_DATASET = "designs";
const DAM_NS          = "http://design-asset-manager.local/";

// ─── UTILITIES ───────────────────────────────────────────────────────────────
function fileExt(name) { return (name || "").split(".").pop().toLowerCase(); }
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
function sparqlEscape(str) {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g,  '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

// ─── CODEMIRROR LANGUAGE MAP ─────────────────────────────────────────────────
function langExtension(ext) {
  if (ext === "html") return html();
  if (ext === "css")  return css();
  if (ext === "js")   return javascript();
  return [];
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

// ─── CODEMIRROR EDITOR COMPONENT ─────────────────────────────────────────────
function CodeEditor({ content, ext, onChange }) {
  const wrapRef  = useRef(null);
  const editorRef = useRef(null);

  useEffect(() => {
    if (!wrapRef.current) return;

    // Destroy previous instance if switching assets
    if (editorRef.current) {
      editorRef.current.destroy();
      editorRef.current = null;
    }

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChange(update.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: content,
      extensions: [
        basicSetup,
        oneDark,
        langExtension(ext),
        updateListener,
        EditorView.theme({
          "&": { height: "100%", background: "#0d1117" },
          ".cm-content": { fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px" },
          ".cm-gutters": { background: "#0d1117", borderRight: "1px solid #2a2a2a" },
        }),
      ],
    });

    editorRef.current = new EditorView({ state, parent: wrapRef.current });

    return () => {
      if (editorRef.current) {
        editorRef.current.destroy();
        editorRef.current = null;
      }
    };
    // Re-mount editor only when the asset changes (content identity), not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ext, content === undefined]);   // keyed on ext + whether content is defined

  return (
    <div
      ref={wrapRef}
      style={{ height: "100%", overflow: "auto" }}
    />
  );
}

// ─── FUSEKI CLIENT HOOK ───────────────────────────────────────────────────────
function useFuseki(host, port, dataset) {
  const queryUrl  = `http://${host}:${port}/${dataset}/query`;
  const updateUrl = `http://${host}:${port}/${dataset}/update`;

  const ping = useCallback(async () => {
    try {
      const res = await fetch(queryUrl, {
        method: "POST",
        headers: { "Content-Type": "application/sparql-query", "Accept": "application/sparql-results+json" },
        body: "ASK {}",
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch { return false; }
  }, [queryUrl]);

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
      headers: { "Content-Type": "application/sparql-query", "Accept": "application/sparql-results+json" },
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

  const getContent = useCallback(async (id) => {
    const sparql = `
      PREFIX dam: <${DAM_NS}>
      SELECT ?content WHERE {
        GRAPH <${DAM_NS}asset/${id}> { ?asset dam:content ?content . }
      }
    `;
    const res = await fetch(queryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/sparql-query", "Accept": "application/sparql-results+json" },
      body: sparql,
    });
    if (!res.ok) throw new Error(`Fuseki SELECT failed: ${res.status}`);
    const json = await res.json();
    if (!json.results.bindings.length) throw new Error("Asset not found in Fuseki");
    return json.results.bindings[0].content.value;
  }, [queryUrl]);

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
  const [view,     setView]     = useState("preview"); // preview | source | edit
  const [dragOver, setDragOver] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [saving,   setSaving]   = useState(false);

  // editContent tracks live edits separately from selected.content
  // so unsaved changes don't bleed into preview/source
  const [editContent, setEditContent] = useState("");
  const [isDirty,     setIsDirty]     = useState(false);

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
    try { setAssets(await fuseki.listAssets()); }
    catch (e) { toast(`Failed to load assets: ${e.message}`, "error"); }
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
    if (isDirty) {
      if (!window.confirm("You have unsaved edits. Discard and switch assets?")) return;
    }
    try {
      const content = await fuseki.getContent(asset.id);
      setSelected({ ...asset, content });
      setEditContent(content);
      setIsDirty(false);
      setView("preview");
    } catch (e) {
      toast(`Failed to load asset: ${e.message}`, "error");
    }
  }, [fuseki, isDirty, toast]);

  // ── Handle editor changes ────────────────────────────────────────────────────
  const handleEditorChange = useCallback((newContent) => {
    setEditContent(newContent);
    setIsDirty(newContent !== selected?.content);
  }, [selected]);

  // ── Save edits to Fuseki ─────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!selected || !isDirty) return;
    setSaving(true);
    try {
      await fuseki.updateContent(selected.id, editContent);
      // Update selected.content to reflect saved state
      setSelected((s) => ({ ...s, content: editContent }));
      setIsDirty(false);
      toast("Saved to Fuseki", "info");
      await fetchAssets(); // refresh size in sidebar
    } catch (e) {
      toast(`Save failed: ${e.message}`, "error");
    }
    setSaving(false);
  }, [fuseki, selected, editContent, isDirty, fetchAssets, toast]);

  // ── Keyboard shortcut: Cmd/Ctrl+S to save ───────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s" && view === "edit") {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [view, handleSave]);

  // ── Delete asset ─────────────────────────────────────────────────────────────
  const handleDelete = useCallback(async (id) => {
    try {
      await fuseki.deleteAsset(id);
      toast("Asset deleted from Fuseki");
      if (selected?.id === id) { setSelected(null); setIsDirty(false); }
      await fetchAssets();
    } catch (e) {
      toast(`Delete failed: ${e.message}`, "error");
    }
  }, [fuseki, selected, fetchAssets, toast]);

  // ── Download ─────────────────────────────────────────────────────────────────
  const handleDownload = useCallback(() => {
    if (!selected) return;
    // Download the saved version (selected.content), not the unsaved edit buffer
    const mimeMap = { html: "text/html", css: "text/css", js: "application/javascript" };
    const blob    = new Blob([selected.content], { type: mimeMap[fileExt(selected.name)] || "text/plain" });
    const url     = URL.createObjectURL(blob);
    const a       = document.createElement("a");
    a.href = url; a.download = selected.name; a.click();
    URL.revokeObjectURL(url);
  }, [selected]);

  // ── Drag & drop ──────────────────────────────────────────────────────────────
  const onDrop = useCallback((e) => {
    e.preventDefault(); setDragOver(false);
    uploadFiles(Array.from(e.dataTransfer.files));
  }, [uploadFiles]);

  // ── iframe srcdoc — always renders the *saved* content ───────────────────────
  const previewSrc = useCallback(() => {
    if (!selected) return "";
    const csp = `<meta http-equiv="Content-Security-Policy" content="default-src * 'unsafe-inline' 'unsafe-eval' data: blob:">`;
    const ext  = fileExt(selected.name);
    if (ext === "html") return `${csp}\n${selected.content}`;
    if (ext === "css")  return `${csp}<style>${selected.content}</style><div style="padding:24px;font-family:sans-serif;color:#555;font-size:13px">CSS preview — pair with an HTML asset to render.</div>`;
    if (ext === "js")   return `${csp}<script>${selected.content}<\/script><div style="padding:24px;font-family:monospace;color:#555;font-size:13px">JS loaded — open browser console to inspect.</div>`;
    return "";
  }, [selected]);

  const statusLabel = {
    ok:      `fuseki connected  ·  ${host}:${port}/${dataset}`,
    err:     "fuseki unreachable",
    unknown: "checking…",
  }[fusekiStatus];

  // Switch to edit tab
  const openEdit = () => setView("edit");

  // ── Send to external store (stub) ────────────────────────────────────────────
  // Replace the console.log body here when the real integration is ready.
  // `selected` contains: { id, name, ext, size, createdAt, content }
  const handleSendToStore = useCallback(() => {
    if (!selected) return;
    console.group(`[DAM] Send to external store → ${selected.name}`);
    console.log("id:        ", selected.id);
    console.log("name:      ", selected.name);
    console.log("ext:       ", selected.ext);
    console.log("size:      ", selected.size, "bytes");
    console.log("createdAt: ", new Date(selected.createdAt).toISOString());
    console.log("content:\n", selected.content);
    console.groupEnd();
    toast(`[stub] "${selected.name}" logged to console`, "info");
  }, [selected, toast]);

  return (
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
            <button className="dam-btn" onClick={checkHealth} style={{ padding: "6px 12px" }}>PING</button>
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
                {isDirty && <span className="dam-dirty-dot" title="Unsaved changes" />}
              </span>

              {selected && (
                <>
                  <div className="dam-tab-group">
                    <button className={`dam-tab ${view === "preview" ? "active" : ""}`}
                      onClick={() => setView("preview")}>Preview</button>
                    <button className={`dam-tab ${view === "source" ? "active" : ""}`}
                      onClick={() => setView("source")}>Source</button>
                    <button className={`dam-tab edit-tab ${view === "edit" ? "active" : ""}`}
                      onClick={openEdit}>Edit</button>
                  </div>

                  {/* Save button — only shown in edit mode */}
                  {view === "edit" && (
                    <button
                      className="dam-btn save"
                      onClick={handleSave}
                      disabled={!isDirty || saving}
                      style={{ padding: "6px 12px" }}
                    >
                      {saving ? <><span className="dam-loading" />Saving…</> : "⌘ Save"}
                    </button>
                  )}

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
                  <button className="dam-btn send"
                    onClick={handleSendToStore}
                    style={{ padding: "6px 12px" }}>
                    ↑ Send to Store
                  </button>
                </>
              )}
            </div>

            {/* CONTENT PANE */}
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
              ) : view === "source" ? (
                <div className="dam-source-pane">
                  <pre className="dam-code-block">{selected.content}</pre>
                </div>
              ) : (
                /* EDIT TAB */
                <div className="dam-editor-pane">
                  <div className="dam-editor-wrap">
                    <CodeEditor
                      key={selected.id}
                      content={editContent}
                      ext={selected.ext}
                      onChange={handleEditorChange}
                    />
                  </div>
                  <div className="dam-editor-statusbar">
                    <span>{selected.ext.toUpperCase()}</span>
                    <span>{formatBytes(new Blob([editContent]).size)}</span>
                    {isDirty
                      ? <span className="unsaved">● unsaved changes — ⌘S to save</span>
                      : <span>up to date</span>
                    }
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>

        {/* TOAST */}
        <div className="dam-toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`dam-toast ${t.type}`}>
              <div className="dam-toast-dot" />{t.msg}
            </div>
          ))}
        </div>
      </div>
  );
}
