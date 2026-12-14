import { useEffect, useState } from "react";
import { dashboardApi } from "../services/index.js";

// Ang gidaghanon sa repair nga naghulat og approval (For Release). Admin ra.
export default function usePendingRepairs(enabled) {
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () =>
      dashboardApi
        .summary()
        .then((d) => alive && setN(d.pendingRepairs || 0))
        .catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("repairs:changed", load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("repairs:changed", load);
    };
  }, [enabled]);

  return n;
}