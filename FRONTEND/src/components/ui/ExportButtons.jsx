import { useState } from "react";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { downloadCSV, downloadExcel, printTable } from "../../utils/exportClient.js";

// CSV, Excel, ug Print nga icons (sama sa old system)
export default function ExportButtons({ title, columns, getRows }) {
  const [busy, setBusy] = useState("");
  const file = title.replace(/\s+/g, "-");

  const run = (key, fn) => async () => {
    setBusy(key);
    try {
      fn(await getRows());
    } catch (e) {
      window.alert(e.message);
    } finally {
      setBusy("");
    }
  };

  const cls =
    "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-[#DDF8E9] hover:text-[#006B3C] disabled:opacity-50";

  return (
    <div className="flex gap-1.5">
      <button type="button" className={cls} title="Download CSV" aria-label="Download CSV" disabled={!!busy}
        onClick={run("csv", (rows) => downloadCSV(`${file}.csv`, columns, rows))}>
        <FileText size={17} />
      </button>
      <button type="button" className={cls} title="Download Excel" aria-label="Download Excel" disabled={!!busy}
        onClick={run("xls", (rows) => downloadExcel(file, columns, rows))}>
        <FileSpreadsheet size={17} />
      </button>
      <button type="button" className={cls} title="Print" aria-label="Print" disabled={!!busy}
        onClick={run("print", (rows) => printTable(title, columns, rows))}>
        <Printer size={17} />
      </button>
    </div>
  );
}