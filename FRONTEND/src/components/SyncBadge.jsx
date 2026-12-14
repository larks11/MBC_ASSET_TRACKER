import { useEffect, useState } from "react";
import { syncApi } from "../services/syncApi";

// Gamay nga indicator para sa Sidebar: ● Online/Offline + pila ang naghulat ma-sync.
// Gamit:  <SyncBadge />   (ibutang sa ubos sa Sidebar). Ang click mo-adto sa /sync.
export default function SyncBadge({ href = "/sync" }) {
  const [st, setSt] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = (check) =>
      syncApi
        .status(check)
        .then((s) => alive && setSt(s))
        .catch(() => alive && setSt(null));
    load(true);
    const t = setInterval(() => load(true), 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!st) return null;
  const color = !st.configured ? "#9ca3af" : st.online ? "#16a34a" : "#d97706";
  const label = !st.configured ? "Local only" : st.running ? "Nag-sync..." : st.online ? "Online" : "Offline";

  return (
    <a
      href={href}
      title={st.last?.at ? `Katapusang sync: ${new Date(st.last.at).toLocaleString()}` : "Wala pay sync"}
      style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", fontSize: 13, color: "inherit", textDecoration: "none" }}
    >
      <span style={{ width: 9, height: 9, borderRadius: "50%", background: color, display: "inline-block" }} />
      <span>{label}</span>
      {st.pending > 0 && <span style={{ marginLeft: "auto", fontSize: 12, opacity: 0.8 }}>{st.pending} pending</span>}
    </a>
  );
}