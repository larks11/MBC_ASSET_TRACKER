import path from "path";
import { fileURLToPath } from "url";
import ExcelJS from "exceljs";
import { sheetToHtml } from "./sheetToHtml.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(__dirname, "..", "templates", "MBC-SP-ICT-06F2.xlsx");

/* ------------------------------------------------------------------ */
/* Gamay nga gamit                                                     */
/* ------------------------------------------------------------------ */

const fmt = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime()) || x.getFullYear() < 1900) return "";
  return x.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "2-digit" });
};

const TXN = {
  CheckoutRequest: "Checkout request",
  Deploy: "Deploy",
  Return: "Return",
  TurnOver: "Turn over",
  Disposal: "Disposal",
};

const textOf = (cell) => {
  const v = cell.value;
  if (v == null) return "";
  if (typeof v === "object") {
    if (v.richText) return v.richText.map((r) => r.text).join("");
    if (v.text) return String(v.text);
    if (v.result != null) return String(v.result);
    return "";
  }
  return String(v);
};

const norm = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
const colNum = (letters) => letters.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const idOf = (x) => String(x?._id ?? x ?? "");

function parseMerge(ref) {
  const m = String(ref).match(/([A-Z]+)(\d+):([A-Z]+)(\d+)/);
  return m ? { c1: colNum(m[1]), r1: +m[2], c2: colNum(m[3]), r2: +m[4] } : null;
}

const colsWidth = (ws, c1, c2) => {
  let w = 0;
  for (let c = c1; c <= c2; c++) w += ws.getColumn(c).width || 8.43;
  return w;
};

// Gibana-bana kung pila ka linya ang kinahanglan sa text sa usa ka cell (para sa row height)
const linesFor = (text, perLine) =>
  String(text)
    .split("\n")
    .reduce((s, t) => s + Math.max(1, Math.ceil(t.length / Math.max(4, perLine))), 0);

/* ------------------------------------------------------------------ */
/* Merge helper nga dili mawala ang borders sa template                */
/* ------------------------------------------------------------------ */

// Ang ExcelJS nagpaambit sa style object tali sa mga cell nga parehas ang format sa template.
// I-clone una aron ang pagbag-o sa usa ka cell dili makaapekto sa uban (pananglitan ang bold sa label).
const fresh = (cell) => {
  cell.style = JSON.parse(JSON.stringify(cell.style || {}));
  return cell;
};

// I-merge ang r1..r2 x c1..c2 sa usa ka box. Ang gawas nga borders sa template gipabilin,
// ug ang mga merge nga nag-overlap gitangtang una.
function mergeBox(ws, r1, c1, r2, c2) {
  const pick = (cells, side) => {
    for (const c of cells) {
      const e = c.border && c.border[side];
      if (e && e.style) return e;
    }
    return undefined;
  };
  const top = [];
  const bottom = [];
  const left = [];
  const right = [];
  for (let c = c1; c <= c2; c++) {
    top.push(ws.getCell(r1, c));
    bottom.push(ws.getCell(r2, c));
  }
  for (let r = r1; r <= r2; r++) {
    left.push(ws.getCell(r, c1));
    right.push(ws.getCell(r, c2));
  }
  const edge = {
    top: pick(top, "top"),
    bottom: pick(bottom, "bottom"),
    left: pick(left, "left"),
    right: pick(right, "right"),
  };

  // Ang font/alignment sa label (bold, size) kinahanglan ibalik human sa merge
  const m0 = ws.getCell(r1, c1);
  const keep = { font: m0.font, alignment: m0.alignment, fill: m0.fill };

  for (const ref of [...(ws.model.merges || [])]) {
    const m = parseMerge(ref);
    if (m && m.r1 <= r2 && m.r2 >= r1 && m.c1 <= c2 && m.c2 >= c1) ws.unMergeCells(ref);
  }
  if (r1 !== r2 || c1 !== c2) ws.mergeCellsWithoutStyle(r1, c1, r2, c2);

  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) fresh(ws.getCell(r, c));

  const master = ws.getCell(r1, c1);
  if (keep.font) master.font = JSON.parse(JSON.stringify(keep.font));
  if (keep.alignment) master.alignment = JSON.parse(JSON.stringify(keep.alignment));
  if (keep.fill) master.fill = JSON.parse(JSON.stringify(keep.fill));

  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const b = {};
      if (r === r1 && edge.top) b.top = edge.top;
      if (r === r2 && edge.bottom) b.bottom = edge.bottom;
      if (c === c1 && edge.left) b.left = edge.left;
      if (c === c2 && edge.right) b.right = edge.right;
      ws.getCell(r, c).border = b;
    }
  }
  return ws.getCell(r1, c1);
}

function findAnchor(ws, key, maxRow = 24) {
  let found = null;
  ws.eachRow((row, n) => {
    if (found || n > maxRow) return;
    row.eachCell((c) => {
      if (found || c.master.address !== c.address) return;
      if (norm(textOf(c)) === key) found = c;
    });
  });
  return found;
}

const rich = (label, value, base, sep) => ({
  richText: [
    { text: label + sep, font: { ...base, bold: true } },
    { text: value, font: { ...base, bold: false } },
  ],
});

/* ------------------------------------------------------------------ */
/* Ibabaw nga bahin (Asset ID, Type, Location, Brand, ...)             */
/* Ang matag field naay klaro nga box sa template (tan-awa ang FIELDS) */
/*   inline : "LABEL: value" sa usa ka merged nga box                  */
/*   below  : label sa taas, value sa ubos nga row                     */
/*   stack  : label ug value sa 2 ka linya sa tall nga box             */
/*   side   : label sa wala, value box sa tuo                          */
/*   row    : label sa wala (B:D), value sa E:N                         */
/* ------------------------------------------------------------------ */

const FIELDS = [
  { key: "ASSETID", mode: "inline", to: "H", get: (a) => a.assetId },
  { key: "ASSETTYPE", mode: "inline", to: "N", get: (a) => a.assetType },
  { key: "LOCATION", mode: "inline", to: "N", get: (a) => a.location },
  { key: "BRAND", mode: "below", to: "F", get: (a) => a.brand },
  { key: "SERIALNO", mode: "below", to: "J", get: (a) => a.serialNo },
  { key: "MODEL", mode: "below", to: "N", get: (a) => a.model },
  { key: "WARRANTY", mode: "stack", to: "F", get: (a) => fmt(a.warrantyDate) },
  { key: "RECEIVINGDATE", mode: "side", labelTo: "J", from: "K", to: "N", get: (a) => fmt(a.receivedDate) },
  { key: "OPERATINGSYSTEM", mode: "row", get: (a) => a.specs?.operatingSystem },
  { key: "SYSTEMTYPE", mode: "row", get: (a) => a.specs?.systemType },
  { key: "PROCESSOR", mode: "row", get: (a) => a.specs?.processor },
  { key: "RAM", mode: "row", get: (a) => a.specs?.ram },
  { key: "HARDDISK", mode: "row", get: (a) => a.specs?.hardDisk },
  { key: "MOTHERBOARD", mode: "row", get: (a) => a.specs?.motherboard },
  { key: "OPTICALDISKDRIVE", mode: "row", get: (a) => a.specs?.opticalDiskDrive },
  { key: "CARDREADER", mode: "row", get: (a) => a.specs?.cardReader },
  { key: "PROGRAMSINSTALLED", mode: "row", get: (a) => a.specs?.programsInstalled },
];

const LEFT_MID = { vertical: "middle", horizontal: "left", wrapText: true };

function growRow(ws, row, lines, lineHeight, min) {
  const r = ws.getRow(row);
  r.height = Math.max(r.height || min, min, lines * lineHeight);
}

function fillField(ws, f, asset) {
  const anchor = findAnchor(ws, f.key);
  if (!anchor) {
    console.warn(`06F2: label "${f.key}" not found in the template.`);
    return;
  }
  const raw = f.get(asset);
  const value = raw === undefined || raw === null ? "" : String(raw).trim();
  const label = textOf(anchor).trim();
  const size = anchor.font?.size || 11;
  const base = { name: "Arial", size };
  const r = anchor.row;
  const c = anchor.col;

  if (f.mode === "inline") {
    const to = colNum(f.to);
    const cell = mergeBox(ws, r, c, r, to);
    if (!value) return;
    cell.value = rich(label, value, base, " ");
    cell.alignment = LEFT_MID;
    growRow(ws, r, linesFor(`${label} ${value}`, colsWidth(ws, c, to) * 0.95), 15, 17.25);
    return;
  }

  if (f.mode === "below") {
    const to = colNum(f.to);
    mergeBox(ws, r, c, r, to); // ang label dili na maputol
    if (!value) return;
    const cell = mergeBox(ws, r + 1, c, r + 1, to);
    cell.value = value;
    cell.font = { name: "Arial", size, bold: false };
    cell.alignment = LEFT_MID;
    growRow(ws, r + 1, linesFor(value, colsWidth(ws, c, to) * 0.95), 15, 21.6);
    return;
  }

  if (f.mode === "stack") {
    const to = colNum(f.to);
    const cell = mergeBox(ws, r, c, r + 1, to);
    cell.alignment = LEFT_MID;
    if (value) cell.value = rich(label, value, base, "\n");
    return;
  }

  if (f.mode === "side") {
    const lab = mergeBox(ws, r, c, r + 1, colNum(f.labelTo));
    lab.alignment = { ...LEFT_MID };
    const cell = mergeBox(ws, r, colNum(f.from), r + 1, colNum(f.to));
    if (!value) return;
    cell.value = value;
    cell.font = { name: "Arial", size, bold: false };
    cell.alignment = LEFT_MID;
    return;
  }

  if (f.mode === "row") {
    const from = c + 3; // ang label naa sa B:D, ang value sa E:N
    const cell = mergeBox(ws, r, from, r, colNum("N"));
    if (!value) return;
    cell.value = value;
    cell.font = { name: "Arial", size: 10, bold: false };
    cell.alignment = LEFT_MID;
    growRow(ws, r, linesFor(value, colsWidth(ws, from, colNum("N")) * 1.1), 13.5, 19.9);
  }
}

/* ------------------------------------------------------------------ */
/* Component history (RAM, Storage, ... nga na-install/transfer/damaged) */
/* ------------------------------------------------------------------ */

const componentName = (c = {}) => {
  const label = [c.assetType, c.capacity].filter(Boolean).join(" ") || "Component";
  const id = c.addOnId ? ` (${c.addOnId})` : "";
  const detail = [c.brand, c.model].filter(Boolean).join(" ");
  return `${label}${id}${detail ? " - " + detail : ""}`;
};

export function describeComponentLog(log, deviceId) {
  const name = componentName(log.component);
  const toHere = idOf(log.toAsset) === String(deviceId);
  const fromHere = idOf(log.fromAsset) === String(deviceId);
  const fromId = log.fromAsset?.assetId;
  const toId = log.toAsset?.assetId;
  let issue;
  let route = "";

  switch (log.action) {
    case "Registered":
      issue = `Component registered: ${name}`;
      break;
    case "Installed":
      issue = `Component installed: ${name}`;
      break;
    case "Removed":
      issue = `Component removed: ${name}`;
      break;
    case "Damaged":
      issue = `Component damaged: ${name}`;
      break;
    case "Transferred":
      if (toHere && !fromHere) {
        issue = `Component transferred in: ${name}`;
        route = fromId ? `From ${fromId}` : "";
      } else {
        issue = `Component transferred out: ${name}`;
        route = toId ? `To ${toId}` : "";
      }
      break;
    default:
      issue = `Component ${String(log.action || "").toLowerCase()}: ${name}`;
  }
  return { issue, solution: [route, log.note].filter(Boolean).join(" - ") };
}

async function loadComponentLogs(assetId) {
  try {
    const { default: ComponentLog } = await import("../models/ComponentLog.js");
    return await ComponentLog.find({ $or: [{ fromAsset: assetId }, { toAsset: assetId }] })
      .populate([
        { path: "component", select: "addOnId assetType capacity brand model" },
        { path: "fromAsset", select: "assetId assetType" },
        { path: "toAsset", select: "assetId assetType" },
      ])
      .sort("date")
      .lean();
  } catch (e) {
    console.warn("06F2: component history not loaded:", e.message);
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* History table: DATE, TICKET #, ISSUE/REQUEST, SOLUTION, REMARKS, CHECKED BY */
/* ------------------------------------------------------------------ */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function buildRows({ asset, repairs = [], transactions = [], maintenance = [], components = [] }) {
  const rows = [
    ...repairs.map((r) => ({
      date: r.dateReceived,
      ticket: r.ticketNo,
      issue: [r.problem, r.diagnosis && `Diagnosis: ${r.diagnosis}`].filter(Boolean).join("\n"),
      solution: [r.solution, r.recommendation && `Recommendation: ${r.recommendation}`].filter(Boolean).join("\n"),
      remarks: r.isNote
        ? r.remarks || ""
        : [
            r.status && `Status: ${r.status}`,
            (r.repairedBy || r.technician) && `Repaired by: ${r.repairedBy || r.technician}`,
            r.dateFinished && `Repaired: ${fmt(r.dateFinished)}`,
            r.remarks,
          ]
            .filter(Boolean)
            .join(" | "),
      checkedBy: r.approvedBy || r.checkedBy || "",
    })),

    ...transactions.map((t) => ({
      date: t.completedAt || t.date,
      ticket: t.transactionNo,
      issue: [TXN[t.type] || t.type, t.employeeSnapshot?.name].filter(Boolean).join(" - "),
      solution: "",
      remarks: t.remarks || "",
      checkedBy: "",
    })),

    ...maintenance.map((m) => {
      const mi = MONTHS.findIndex((x) => String(m.month || "").toLowerCase().startsWith(x.toLowerCase()));
      return {
        date: new Date(Number(m.year) || 0, mi >= 0 ? mi : 0, 1),
        dateLabel: `${mi >= 0 ? MONTHS[mi] + " " : ""}${m.year}`,
        ticket: "",
        issue: `Maintenance - ${String(m.logType || "").replaceAll("_", " ")}`,
        solution: "",
        remarks: "",
        checkedBy: "",
      };
    }),

    ...components.map((log) => {
      const d = describeComponentLog(log, asset?._id);
      return {
        date: log.date,
        ticket: log.ticketNo || "",
        issue: d.issue,
        solution: d.solution,
        remarks: log.by ? `By: ${log.by}` : "",
        checkedBy: "",
      };
    }),
  ];

  return rows.sort((a, b) => new Date(a.date) - new Date(b.date));
}

function spanEnd(ws, cell) {
  let end = cell.col;
  for (;;) {
    const n = ws.getCell(cell.row, end + 1);
    if (n.isMerged && n.master.address === cell.address) end++;
    else break;
  }
  return end;
}

function headerKey(text) {
  const n = norm(text);
  if (n.startsWith("DATE")) return "date";
  if (n.startsWith("TICKET")) return "ticket";
  if (n.startsWith("ISSUE")) return "issue";
  if (n.startsWith("SOLUTION")) return "solution";
  if (n.startsWith("REMARKS")) return "remarks";
  if (n.startsWith("CHECKEDBY")) return "checkedBy";
  return null;
}

function findHistoryTable(ws) {
  let found = null;
  ws.eachRow((row) => {
    if (found) return;
    const groups = {};
    row.eachCell((c) => {
      if (c.master.address !== c.address) return;
      const key = headerKey(textOf(c));
      if (key && !groups[key]) groups[key] = { start: c.col, end: spanEnd(ws, c) };
    });
    if (groups.ticket && groups.issue) found = { row: row.number, groups };
  });
  return found;
}

const THIN = { style: "thin" };
const BORDER = { top: THIN, bottom: THIN, left: THIN, right: THIN };

function fillHistory(ws, entries) {
  const hdr = findHistoryTable(ws);
  if (!hdr) {
    console.warn("06F2: History header row not found in the template.");
    return;
  }

  const groups = Object.entries(hdr.groups);
  const first = Math.min(...groups.map(([, g]) => g.start));
  const last = Math.max(...groups.map(([, g]) => g.end));
  const lastTemplateRow = ws.rowCount;
  let written = 0;
  let lastRow = hdr.row;

  for (const [i, e] of entries.entries()) {
    const r = hdr.row + 1 + i;

    // ayaw i-overwrite ang naa nay sulod (pananglitan pirma / footer)
    let blocked = false;
    for (let c = first; c <= last; c++) {
      if (textOf(ws.getCell(r, c)).trim()) {
        blocked = true;
        break;
      }
    }
    if (blocked) break;

    const values = {
      date: e.dateLabel || fmt(e.date),
      ticket: e.ticket,
      issue: e.issue,
      solution: e.solution,
      remarks: e.remarks,
      checkedBy: e.checkedBy,
    };

    let lines = 1;
    for (const [key, g] of groups) {
      if (g.end > g.start && !ws.getCell(r, g.start).isMerged) {
        let free = true;
        for (let c = g.start + 1; c <= g.end; c++) if (ws.getCell(r, c).isMerged) free = false;
        if (free) ws.mergeCellsWithoutStyle(r, g.start, r, g.end);
      }
      for (let c = g.start; c <= g.end; c++) fresh(ws.getCell(r, c)).border = BORDER;

      const text = String(values[key] ?? "");
      const cell = ws.getCell(r, g.start);
      cell.value = text;
      cell.font = { name: "Arial", size: key === "ticket" ? 8 : 9 };
      cell.alignment = {
        vertical: "top",
        horizontal: key === "date" || key === "ticket" ? "center" : "left",
        wrapText: true,
      };
      lines = Math.max(lines, linesFor(text, Math.floor(colsWidth(ws, g.start, g.end) * 1.1)));
    }

    ws.getRow(r).height = Math.max(19.9, lines * 12 + 4);
    written++;
    lastRow = r;
  }

  if (written < entries.length) {
    console.warn(`06F2: only ${written} of ${entries.length} history rows fit above existing content.`);
  }

  if (lastRow > lastTemplateRow) {
    // Molapas sa 20 ka rows sa template: i-extend ang print area ug ibalik ang header sa sunod nga page
    ws.pageSetup.printArea = `A1:O${lastRow + 1}`;
    ws.pageSetup.printTitlesRow = `${hdr.row}:${hdr.row}`;
  } else {
    // Naay taas nga rows sa sulod sa template: ipaubos ang print scale aron magkasakto gihapon sa usa ka page
    let total = 0;
    for (let r = 1; r <= lastTemplateRow; r++) total += ws.getRow(r).height || 15;
    const PAGE_FIT = 985; // sheet height (points) nga mosakto sa A4 sa 77% nga scale
    if (total > PAGE_FIT) {
      ws.pageSetup.scale = Math.max(55, Math.floor((ws.pageSetup.scale || 77) * (PAGE_FIT / total)));
    }
  }
}

/* ------------------------------------------------------------------ */

async function fillWorkbook(data) {
  const { asset } = data;
  const components = Array.isArray(data.components) ? data.components : await loadComponentLogs(asset._id);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TEMPLATE);
  const ws = wb.getWorksheet("06F2") || wb.worksheets[0];

  for (const f of FIELDS) fillField(ws, f, asset);
  fillHistory(ws, buildRows({ ...data, components }));

  return wb;
}

// Ang footer sa template ("MBC-SP-ICT-06F2 / Rev. 1 19/04/24") para sa print
const footerOf = (ws) =>
  String(ws.headerFooter?.oddFooter || "")
    .replace(/&[LCR]/g, "")
    .replace(/&"[^"]*"/g, "")
    .replace(/&\d+/g, "")
    .trim();

// Ang mismong .xlsx nga ma-download
export async function buildHistoryWorkbook(data) {
  const wb = await fillWorkbook(data);
  return wb.xlsx.writeBuffer();
}

// Preview/Print: gi-save ug gi-basa usab ang file, aron parehas gyud sa ma-download
export async function buildHistoryPreviewHtml(data) {
  const wb = await fillWorkbook(data);
  const buffer = await wb.xlsx.writeBuffer();

  const again = new ExcelJS.Workbook();
  await again.xlsx.load(buffer);
  const ws = again.getWorksheet("06F2") || again.worksheets[0];

  return sheetToHtml(again, ws, {
    title: `06F2 ${data.asset.assetId}`,
    footer: footerOf(ws),
  });
}
