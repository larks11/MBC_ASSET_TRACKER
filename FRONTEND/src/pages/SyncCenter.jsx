import { useCallback, useEffect, useRef, useState } from "react";
import { syncApi, saveBlob } from "../services/syncApi";

// Sync & Backup page. Self-contained (walay dependency sa ubang UI components).
// Idugang sa App.jsx:  <Route path="/sync" element={<AdminRoute><SyncCenter /></AdminRoute>} />

const S = {
  page: { padding: 24, maxWidth: 980, margin: "0 auto", fontFamily: "inherit" },
  card: { background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20, marginBottom: 16 },
  h2: { margin: "0 0 4px", fontSize: 18 },
  muted: { color: "#6b7280", fontSize: 13, margin: "0 0 14px" },
  row: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" },
  btn: { padding: "9px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 14 },
  primary: { background: "#2563eb", borderColor: "#2563eb", color: "#fff" },
  danger: { background: "#dc2626", borderColor: "#dc2626", color: "#fff" },
  stat: { flex: "1 1 160px", background: "#f9fafb", borderRadius: 8, padding: "10px 14px" },
  statLabel: { fontSize: 12, color: "#6b7280" },
  statValue: { fontSize: 18, fontWeight: 600 },
};

const fmt = (d) => (d ? new Date(d).toLocaleString() : "—");
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil((n || 0) / 1024)} KB`);

export default function SyncCenter() {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(null); // ngalan sa gibuhat karon
  const [msg, setMsg] = useState(null); // { type: 'ok'|'err', text }
  const [result, setResult] = useState(null);
  const [mode, setMode] = useState("merge");
  const [cloudBackups, setCloudBackups] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async (check = false) => {
    try {
      setSt(await syncApi.status(check));
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    }
  }, []);

  useEffect(() => {
    load(true);
    const t = setInterval(() => load(false), 4000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (name, fn, okText) => {
    setBusy(name);
    setMsg(null);
    try {
      const r = await fn();
      setResult(r && typeof r === "object" ? r : null);
      if (okText) setMsg({ type: "ok", text: typeof okText === "function" ? okText(r) : okText });
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    } finally {
      setBusy(null);
      load(true);
    }
  };

  const syncNow = () =>
    act(
      "sync",
      () => syncApi.run("both"),
      (r) => `Human na ang sync: ${r.pulled} gikuha gikan sa cloud, ${r.pushed} gi-upload, ${r.deleted} delete.${r.errors?.length ? " May mga error, tan-awa sa ubos." : ""}`
    );

  const restore = () => {
    if (
      !window.confirm(
        "I-RESTORE gikan sa cloud?\n\nMalimpyohan ang TANAN nga data sa computer nga ni ug ilisan sa data gikan sa cloud. " +
          "Naay automatic nga backup una sa local nga folder. Ipadayon?"
      )
    )
      return;
    act("restore", () => syncApi.restore(), (r) => `Na-restore: ${r.pulled} ka records gikan sa cloud.`);
  };

  const exportBackup = () =>
    act("export", async () => {
      saveBlob(await syncApi.exportBackup(), `IAMS-backup-${new Date().toISOString().slice(0, 10)}.zip`);
    }, "Na-download ang backup file.");

  const onImportFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (
      mode === "replace" &&
      !window.confirm("REPLACE: ilisan ang TANAN nga data niining computer sa sulod sa backup file. Naay automatic nga backup una. Ipadayon?")
    )
      return;
    act(
      "import",
      () => syncApi.importBackup(f, mode),
      (r) => `Na-import (${r.mode}). ${Object.values(r.collections).reduce((a, b) => a + b, 0)} ka records.`
    );
  };

  const toCloud = () =>
    act("cloudBackup", async () => {
      const r = await syncApi.backupToCloud();
      setCloudBackups(await syncApi.cloudBackups().catch(() => null));
      return r;
    }, (r) => `Na-upload ang backup sa cloud (${size(r.size)}).`);

  const showCloud = () => act("cloudList", async () => { setCloudBackups(await syncApi.cloudBackups()); return null; });

  const online = st?.online;
  const last = st?.last;
  const disabled = Boolean(busy) || st?.running;

  return (
    <div style={S.page}>
      <h1 style={{ margin: "0 0 16px" }}>Sync &amp; Backup</h1>

      <div style={S.card}>
        <div style={S.row}>
          <div style={S.stat}>
            <div style={S.statLabel}>Cloud</div>
            <div style={{ ...S.statValue, color: !st?.configured ? "#6b7280" : online ? "#16a34a" : "#d97706" }}>
              {!st ? "…" : !st.configured ? "Wala ma-set" : online ? "● Online" : "● Offline"}
            </div>
          </div>
          <div style={S.stat}>
            <div style={S.statLabel}>Naghulat ma-sync</div>
            <div style={S.statValue}>{st?.pending ?? "—"}</div>
          </div>
          <div style={S.stat}>
            <div style={S.statLabel}>Katapusang sync</div>
            <div style={{ ...S.statValue, fontSize: 14 }}>{fmt(last?.at)}</div>
            {last && <div style={{ fontSize: 12, color: last.ok ? "#16a34a" : "#dc2626" }}>{last.ok ? "Malampuson" : last.error || "May error"}</div>}
          </div>
          <div style={S.stat}>
            <div style={S.statLabel}>Auto-sync</div>
            <div style={{ ...S.statValue, fontSize: 14 }}>{st?.autoSync ? `matag ${st.intervalMinutes} min` : "Off"}</div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>Device: {st?.deviceId || "—"}</div>
          </div>
        </div>
        {!st?.configured && (
          <p style={{ ...S.muted, marginTop: 12, color: "#b45309" }}>
            Ibutang ang Atlas connection string sa <code>BACKEND/.env</code> (<code>ATLAS_URI</code>) ug i-restart ang system.
          </p>
        )}
        {st?.running && <p style={{ ...S.muted, marginTop: 12 }}>Nagdagan ang sync: {st.step || "..."}</p>}
      </div>

      {msg && (
        <div style={{ ...S.card, background: msg.type === "ok" ? "#f0fdf4" : "#fef2f2", borderColor: msg.type === "ok" ? "#bbf7d0" : "#fecaca" }}>
          {msg.text}
        </div>
      )}

      <div style={S.card}>
        <h2 style={S.h2}>Update / Sync</h2>
        <p style={S.muted}>
          I-upload ang mga bag-ong data niining computer sa cloud ug kuhaon ang mga bag-ong data gikan sa pikas computer. Kung walay internet, magpadayon ra ang system.
        </p>
        <div style={S.row}>
          <button style={{ ...S.btn, ...S.primary }} disabled={disabled || !st?.configured} onClick={syncNow}>
            {busy === "sync" || st?.running ? "Nag-sync..." : "Sync Now"}
          </button>
          <button style={{ ...S.btn, ...S.danger }} disabled={disabled || !st?.configured} onClick={restore}>
            Restore from Cloud (bag-ong computer)
          </button>
        </div>
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>Backup file (flash drive / walay internet)</h2>
        <p style={S.muted}>I-export ang tanan nga data ug files isip usa ka zip, ug i-import sa pikas computer.</p>
        <div style={S.row}>
          <button style={S.btn} disabled={disabled} onClick={exportBackup}>Export Backup</button>
          <select style={S.btn} value={mode} onChange={(e) => setMode(e.target.value)} disabled={disabled}>
            <option value="merge">Import: Merge (i-dugang, walay ma-delete)</option>
            <option value="replace">Import: Replace (ilisan ang tanan)</option>
          </select>
          <button style={S.btn} disabled={disabled} onClick={() => fileRef.current?.click()}>Import Backup…</button>
          <input ref={fileRef} type="file" accept=".zip,application/zip" hidden onChange={onImportFile} />
        </div>
      </div>

      <div style={S.card}>
        <h2 style={S.h2}>Cloud backups</h2>
        <p style={S.muted}>Kopya sa tanan nga data sa cloud (gitipigan ang katapusang 10).</p>
        <div style={S.row}>
          <button style={S.btn} disabled={disabled || !st?.configured} onClick={toCloud}>Backup to Cloud</button>
          <button style={S.btn} disabled={disabled || !st?.configured} onClick={showCloud}>Ipakita ang listahan</button>
        </div>
        {cloudBackups && (
          <table style={{ width: "100%", marginTop: 12, fontSize: 14, borderCollapse: "collapse" }}>
            <tbody>
              {cloudBackups.length === 0 && <tr><td style={{ color: "#6b7280" }}>Wala pay backup sa cloud.</td></tr>}
              {cloudBackups.map((b) => (
                <tr key={b.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "6px 0" }}>{b.filename}</td>
                  <td>{size(b.size)}</td>
                  <td>{fmt(b.uploadedAt)}</td>
                  <td>{b.deviceId || ""}</td>
                  <td style={{ textAlign: "right" }}>
                    <button style={{ ...S.btn, padding: "4px 10px" }} onClick={async () => saveBlob(await syncApi.downloadCloudBackup(b.id), b.filename)}>
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {(result?.errors?.length > 0 || result?.conflicts?.length > 0 || result?.notes?.length > 0 || result?.snapshot) && (
        <div style={S.card}>
          <h2 style={S.h2}>Detalye sa katapusang buhat</h2>
          {result.snapshot && <p style={S.muted}>Automatic nga backup una sa pagbag-o: <code>{result.snapshot}</code></p>}
          {result.errors?.length > 0 && (
            <>
              <strong style={{ color: "#dc2626" }}>Mga error (ipadayon sa sunod nga sync):</strong>
              <ul>{result.errors.map((e, i) => <li key={i}>{e.step}: {e.message}</li>)}</ul>
            </>
          )}
          {result.notes?.length > 0 && (
            <>
              <strong>Gi-ayo nga parehas nga ID:</strong>
              <ul>
                {result.notes.map((n, i) => (
                  <li key={i}>
                    {n.model} — {n.field}: {String(n.value)} {n.action === "renumbered" ? `→ ${n.newValue}` : "(gi-ilisan ang mas bag-ong duplicate)"}
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.conflicts?.length > 0 && (
            <>
              <strong style={{ color: "#b45309" }}>Conflicts nga gi-skip:</strong>
              <ul>{result.conflicts.map((c, i) => <li key={i}>{c.model} {c.field}: {String(c.value)} — {c.reason}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}