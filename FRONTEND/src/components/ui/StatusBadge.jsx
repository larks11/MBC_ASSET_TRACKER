import { STATUS_STYLES } from "../../utils/format.js";

const EXTRA = {
  "For Release": "bg-sky-50 text-sky-700 ring-sky-600/20",
};

export default function StatusBadge({ status }) {
  const style = EXTRA[status] || STATUS_STYLES[status] || "bg-slate-100 text-slate-600 ring-slate-500/20";
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      {status || "—"}
    </span>
  );
}