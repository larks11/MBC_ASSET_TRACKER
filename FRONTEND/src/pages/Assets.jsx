import { useEffect, useState } from "react";
import { History, Pencil, Plus, Puzzle, QrCode, Trash2, Wrench, X } from "lucide-react";
import { assetApi, componentApi } from "../services/index.js";
import usePaginated from "../hooks/usePaginated.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import FilterSelect from "../components/ui/FilterSelect.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import Modal from "../components/ui/Modal.jsx";
import Field from "../components/ui/Field.jsx";
import Button from "../components/ui/Button.jsx";
import Notice from "../components/ui/Notice.jsx";
import ExportButtons from "../components/ui/ExportButtons.jsx";
import AssetHistoryModal from "../components/ui/AssetHistoryModal.jsx";
import RepairEntryModal from "../components/ui/RepairEntryModal.jsx";
import AssetQrModal from "../components/ui/AssetQrModal.jsx";
import { fmtDate } from "../utils/format.js";
import {
  ADDON_NAMES, ADDON_STATUSES, ASSET_STATUSES, ASSET_TYPES, COMPANIES, RAM_SIZES, STORAGE_SIZES, SYSTEM_TYPES,
} from "../utils/constants.js";

const SPEC_TYPES = ["Laptop", "Desktop", "Server"];
const COMPUTER_TYPES = ["Laptop", "Desktop"];

const EMPTY_SPECS = {
  operatingSystem: "", systemType: "", processor: "", ram: "", hardDisk: "",
  motherboard: "", opticalDiskDrive: "", cardReader: "", programsInstalled: "",
};
const EMPTY = {
  assetType: "", company: "", brand: "", model: "", serialNo: "", location: "",
  rfNo: "", acumaticaRI: "", poNo: "", datePurchased: "", supplier: "", invoiceNo: "", invoiceDate: "",
  rrNo: "", amount: "", warrantyDate: "", receivedDate: "", remarks: "",
  specs: EMPTY_SPECS,
};

// Kinahanglan (sama sa old system). Gi-check sa pag-add ra, dili sa pag-edit.
const REQUIRED = {
  company: "Company", assetType: "Asset type", brand: "Brand", model: "Model", serialNo: "Serial no.",
  supplier: "Supplier", poNo: "Purchase no.", amount: "Item amount", location: "Location",
  rfNo: "RF no.", invoiceNo: "Invoice no.", warrantyDate: "Warranty", receivedDate: "Received date",
};
const SPEC_REQUIRED = { operatingSystem: "O.S.", systemType: "System type", processor: "Processor" };

const today = () => new Date().toISOString().slice(0, 10);
const dateInput = (d) => (d ? String(d).slice(0, 10) : "");
const blank = (v) => (v === undefined || v === null ? "" : v);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null));
const badYear = (d) => !!d && Number(String(d).slice(0, 4)) < 1900;

// Item amount: whole numbers ra (walay decimal)
const blockNonInt = (e) => {
  if ([".", ",", "e", "E", "+", "-"].includes(e.key)) e.preventDefault();
};
const AMOUNT_PROPS = { type: "number", min: "0", step: "1", inputMode: "numeric", onKeyDown: blockNonInt };
const toAmount = (v) => Math.round(Number(v));

function toForm(a) {
  const f = { ...EMPTY, specs: { ...EMPTY_SPECS } };
  Object.keys(EMPTY).forEach((k) => {
    if (k === "specs") return;
    f[k] = blank(a[k]);
  });
  ["datePurchased", "invoiceDate", "warrantyDate", "receivedDate"].forEach((k) => (f[k] = dateInput(a[k])));
  if (f.amount !== "") f.amount = String(Math.round(Number(f.amount)));
  Object.keys(EMPTY_SPECS).forEach((k) => (f.specs[k] = blank(a.specs?.[k])));
  return f;
}

function toPayload(f) {
  const out = { category: "Non-Consumable" };
  Object.entries(f).forEach(([k, v]) => {
    if (k === "specs") out.specs = Object.fromEntries(Object.entries(v).map(([sk, sv]) => [sk, sv === "" ? null : sv]));
    else if (k === "amount") out.amount = v === "" ? null : toAmount(v);
    else out[k] = v === "" ? null : v;
  });
  out.assetType = f.assetType;
  return out;
}

const TONES = {
  dark: "bg-navy-900 text-white hover:bg-navy-800",
  solid: "bg-brand-600 text-white hover:bg-brand-700",
  soft: "bg-brand-100 text-brand-700 hover:bg-brand-200",
  outline: "border border-brand-600 bg-white text-brand-700 hover:bg-brand-50",
  gold: "bg-amber-100 text-amber-700 hover:bg-amber-200",
};

function IconBtn({ title, icon: Icon, tone, onClick, dim }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${TONES[tone]} ${dim ? "opacity-40" : ""}`}>
      <Icon size={15} />
    </button>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Components: RAM, Storage, Video Card, Motherboard, Power Supply     */
/* ------------------------------------------------------------------ */
const PART_SECTIONS = ["RAM", "Storage", "Video Card", "Motherboard", "Power Supply"];
const typeFor = (section, deviceType) =>
  section === "Storage" ? (deviceType === "Laptop" ? "Internal Storage - LC" : "Internal Storage - DC") : section;
const sizesFor = (section) => (section === "RAM" ? RAM_SIZES : section === "Storage" ? STORAGE_SIZES : null);
const MAX_QTY = 50;
const NEW_PART = () => ({ capacity: "", quantity: "1", brand: "", model: "", serialNo: "", description: "", amount: "" });
const emptyParts = () => Object.fromEntries(PART_SECTIONS.map((s) => [s, [NEW_PART()]]));
// Ang quantity nga "1" default ra, busa dili kini maisip nga naay sulod ang row
const isBlankRow = (r) => Object.entries(r).every(([k, v]) => v === "" || (k === "quantity" && v === "1"));
const qtyOf = (r) => Math.max(1, Math.floor(Number(r.quantity) || 1));
const unitsIn = (rows) => rows.filter((r) => !isBlankRow(r)).reduce((n, r) => n + qtyOf(r), 0);
const countFilled = (parts) => PART_SECTIONS.reduce((n, s) => n + unitsIn(parts[s]), 0);
const partsFromFailed = (failed) => {
  const p = Object.fromEntries(PART_SECTIONS.map((s) => [s, []]));
  failed.forEach((f) => p[f.section].push(f.row));
  PART_SECTIONS.forEach((s) => { if (!p[s].length) p[s] = [NEW_PART()]; });
  return p;
};

function partsProblems(parts) {
  for (const s of PART_SECTIONS) {
    for (const [i, r] of parts[s].entries()) {
      if (isBlankRow(r)) continue;
      const miss = [];
      const q = Number(r.quantity);
      const qtyOk = Number.isInteger(q) && q >= 1 && q <= MAX_QTY;
      if (sizesFor(s) && !r.capacity) miss.push("capacity");
      if (!qtyOk) miss.push(`quantity (1-${MAX_QTY})`);
      if (!r.brand.trim()) miss.push("brand");
      if (!r.model.trim()) miss.push("model");
      // Kung daghan ang quantity, dili kinahanglan ang S/N (kasagaran lahi-lahi ang matag piraso, i-edit sa ulahi)
      if (qtyOk && q <= 1 && !r.serialNo.trim()) miss.push("S/N");
      if (r.amount === "") miss.push("item amount");
      if (miss.length) return `${s} #${i + 1}: ${miss.join(", ")} required.`;
    }
  }
  return "";
}

const commonFrom = (f) =>
  clean({
    receivedDate: f.receivedDate, rrNo: f.rrNo, supplier: f.supplier, poNo: f.poNo, rfNo: f.rfNo,
    invoiceNo: f.invoiceNo, invoiceDate: f.invoiceDate, warrantyDate: f.warrantyDate,
  });

// I-save ang tanang rows nga naay sulod. target: { id?, deviceType, company }
async function savePartRows(target, parts, common) {
  let ok = 0;
  const failed = [];
  for (const section of PART_SECTIONS) {
    for (const row of parts[section]) {
      if (isBlankRow(row)) continue;
      const { quantity: _q, ...fields } = row;
      const qty = qtyOf(row);
      // Matag piraso kay bulag nga record (naay kaugalingong ID), aron ma-track ang install/transfer/damage sa matag usa
      for (let i = 0; i < qty; i++) {
        try {
          await componentApi.create({
            ...common,
            ...clean(fields),
            amount: toAmount(row.amount),
            assetType: typeFor(section, target.deviceType),
            ...(target.id ? { parentAsset: target.id } : { company: target.company }),
          });
          ok += 1;
        } catch (e) {
          // ibalik ang nahabilin nga quantity sa form aron ma-save usab
          failed.push({ section, row: { ...row, quantity: String(qty - i) }, left: qty - i, msg: `${section}: ${e.message}` });
          break;
        }
      }
    }
  }
  return { ok, failed };
}

function PartsEditor({ parts, setParts }) {
  const [tab, setTab] = useState(PART_SECTIONS[0]);
  const rows = parts[tab];
  const sizes = sizesFor(tab);

  const setRow = (i, k) => (e) => {
    const v = e.target.value;
    setParts((p) => ({ ...p, [tab]: p[tab].map((r, x) => (x === i ? { ...r, [k]: v } : r)) }));
  };
  const add = () => setParts((p) => ({ ...p, [tab]: [...p[tab], NEW_PART()] }));
  const del = (i) => setParts((p) => ({ ...p, [tab]: p[tab].length > 1 ? p[tab].filter((_, x) => x !== i) : [NEW_PART()] }));
  const filled = (s) => unitsIn(parts[s]);

  return (
    <div>
      <div role="tablist" className="mb-3 flex flex-wrap gap-1 border-b border-line">
        {PART_SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
              tab === s ? "border-[#00A651] text-[#006B3C]" : "border-transparent text-slate-500 hover:text-[#003B25]"
            }`}>
            {s}
            {filled(s) > 0 && <span className="rounded-full bg-[#00A651] px-1.5 py-0.5 text-[10px] leading-none text-white">{filled(s)}</span>}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="rounded-xl border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-3">
              {sizes && (
                <Field label={tab === "RAM" ? "Capacity (RAM size)" : "Capacity"} required as="select" value={r.capacity} onChange={setRow(i, "capacity")}>
                  <option value="">Please select ...</option>
                  {sizes.map((s) => <option key={s}>{s}</option>)}
                </Field>
              )}
              <Field label="Quantity" required type="number" min="1" max={MAX_QTY} step="1" value={r.quantity} onChange={setRow(i, "quantity")} />
              <Field label="Brand" required value={r.brand} onChange={setRow(i, "brand")} />
              <Field label="Model" required value={r.model} onChange={setRow(i, "model")} />
              <Field label="S/N" required={qtyOf(r) <= 1} value={r.serialNo} onChange={setRow(i, "serialNo")} />
              <Field label={qtyOf(r) > 1 ? "Item amount (each)" : "Item amount"} required {...AMOUNT_PROPS} value={r.amount} onChange={setRow(i, "amount")} />
              <Field label="Description" value={r.description} onChange={setRow(i, "description")} />
            </div>
            {qtyOf(r) > 1 && (
              <p className="mt-2 text-[11px] text-slate-500">
                Mo-himo og {qtyOf(r)} ka bulag nga {tab} records nga parehas ang details. Ang item amount kay matag usa.{" "}
                {r.serialNo.trim() ? "Parehas ang S/N sa tanan." : "Walay S/N: pwede i-edit sa matag usa sa Add-ons tab."}
              </p>
            )}
            {rows.length > 1 && (
              <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline" onClick={() => del(i)}>
                <X size={13} /> Remove this {tab} row
              </button>
            )}
          </div>
        ))}
      </div>
      <Button variant="secondary" icon={Plus} className="mt-3" onClick={add}>Add another {tab}</Button>
    </div>
  );
}

/* ---------------- Add-on (daghan sa usa ka higayon) ---------------- */
function AddOnModal({ parent, onClose, onSaved }) {
  const [parts, setParts] = useState(emptyParts());
  const [common, setCommon] = useState({
    company: "MAC", receivedDate: today(), rrNo: "", supplier: "", poNo: "", rfNo: "", invoiceNo: "", invoiceDate: "", warrantyDate: "",
  });
  const [spareFor, setSpareFor] = useState("Desktop");
  const [installed, setInstalled] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setC = (k) => (e) => setCommon((c) => ({ ...c, [k]: e.target.value }));

  useEffect(() => {
    if (!parent) return;
    componentApi.installed(parent._id).then((r) => setInstalled(r.items)).catch(() => {});
  }, [parent?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const err = partsProblems(parts);
    if (err) return setError(err);
    if (!countFilled(parts)) return setError("Add at least one component.");
    if ([common.invoiceDate, common.warrantyDate, common.receivedDate].some(badYear)) return setError("Please check the year of the dates.");

    setSaving(true);
    setError("");
    const target = { id: parent?._id, deviceType: parent ? parent.assetType : spareFor, company: parent?.company || common.company };
    const { ok, failed } = await savePartRows(target, parts, commonFrom(common));
    if (!failed.length) {
      return onSaved(parent ? `${ok} component(s) installed on ${parent.assetId}.` : `${ok} component(s) added to the available inventory.`);
    }
    setParts(partsFromFailed(failed));
    setError(`${ok} saved. ${failed.reduce((n, f) => n + f.left, 0)} failed: ${failed[0].msg}`);
    setSaving(false);
  };

  return (
    <Modal
      open
      onClose={saving ? undefined : onClose}
      size="xl"
      title={parent ? `Add-ons · ${parent.assetId}` : "Add-on asset (available inventory)"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
        </>
      }
    >
      <Notice tone="error">{error}</Notice>

      {parent ? (
        <div className="mb-4 overflow-x-auto rounded-xl border border-line">
          <p className="border-b border-line bg-[#DDF8E9] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[#006B3C]">Installed on this device</p>
          {installed.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500">No components yet.</p>
          ) : (
            <table className="w-full min-w-[520px] text-sm">
              <tbody className="divide-y divide-line">
                {installed.map((c) => (
                  <tr key={c._id}>
                    <td className="px-3 py-1.5 font-medium">{c.assetType}{c.capacity ? ` · ${c.capacity}` : ""}</td>
                    <td className="px-3 py-1.5 text-slate-600">{[c.brand, c.model].filter(Boolean).join(" ")}</td>
                    <td className="px-3 py-1.5 text-slate-500">{c.serialNo || "—"}</td>
                    <td className="px-3 py-1.5"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <p className="text-xs text-slate-500 sm:col-span-2">These components are not installed on any device yet. They can be used as replacements during a repair.</p>
          <Field label="Company" as="select" value={common.company} onChange={setC("company")}>
            {COMPANIES.map((c) => <option key={c}>{c}</option>)}
          </Field>
          <Field label="Storage is for" as="select" value={spareFor} onChange={(e) => setSpareFor(e.target.value)}>
            <option>Desktop</option>
            <option>Laptop</option>
          </Field>
        </div>
      )}

      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Components</h3>
      <PartsEditor parts={parts} setParts={setParts} />

      <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Purchase and receiving (para sa tanan)</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Received date" type="date" value={common.receivedDate} onChange={setC("receivedDate")} />
        <Field label="Receiving no." value={common.rrNo} onChange={setC("rrNo")} />
        <Field label="Supplier" value={common.supplier} onChange={setC("supplier")} />
        <Field label="Purchase no." value={common.poNo} onChange={setC("poNo")} />
        <Field label="RF no." value={common.rfNo} onChange={setC("rfNo")} />
        <Field label="Invoice no." value={common.invoiceNo} onChange={setC("invoiceNo")} />
        <Field label="Invoice date" type="date" value={common.invoiceDate} onChange={setC("invoiceDate")} />
        <Field label="Warranty date" type="date" value={common.warrantyDate} onChange={setC("warrantyDate")} />
      </div>
    </Modal>
  );
}

/* ---------------- Add-ons tab ---------------- */
function AddOnHistoryModal({ item, onClose }) {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    componentApi.history(item._id).then(setLogs).catch((e) => setError(e.message));
  }, [item._id]);

  return (
    <Modal open onClose={onClose} size="lg" title={`History · ${item.addOnId}`} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <Notice tone="error">{error}</Notice>
      {!logs && !error && <p className="text-sm text-slate-500">Loading...</p>}
      {logs && logs.length === 0 && <p className="text-sm text-slate-500">No history yet.</p>}
      {logs && logs.length > 0 && (
        <ol className="ml-2 border-l border-line">
          {logs.map((l) => (
            <li key={l._id} className="relative pb-4 pl-5">
              <span className="absolute -left-[6px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500" />
              <p className="text-sm font-medium text-slate-800">
                {l.action}
                {l.fromAsset ? ` · from ${l.fromAsset.assetId}` : ""}
                {l.toAsset ? ` · to ${l.toAsset.assetId}` : ""}
                {l.ticketNo ? ` · ${l.ticketNo}` : ""}
              </p>
              <p className="text-xs text-slate-500">{fmtDate(l.date)}{l.by ? ` · ${l.by}` : ""}</p>
              {l.note && <p className="mt-0.5 text-sm text-slate-600">{l.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

function AddOnEditModal({ item, onClose, onSaved }) {
  const [f, setF] = useState({
    capacity: item.capacity || "", brand: item.brand || "", model: item.model || "", serialNo: item.serialNo || "",
    description: item.description || "",
    amount: item.amount == null || item.amount === "" ? "" : String(Math.round(Number(item.amount))),
    remarks: item.remarks || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const sizes = item.assetType === "RAM" ? RAM_SIZES : item.assetType.startsWith("Internal Storage") ? STORAGE_SIZES : null;

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await componentApi.update(item._id, { ...f, amount: f.amount === "" ? "" : toAmount(f.amount) });
      onSaved(`${item.addOnId} updated.`);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${item.addOnId}? This cannot be undone.`)) return;
    setSaving(true);
    try {
      await componentApi.remove(item._id);
      onSaved(`${item.addOnId} deleted.`);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? undefined : onClose}
      size="md"
      title={`Edit ${item.addOnId} · ${item.assetType}`}
      footer={
        <>
          <Button variant="danger" icon={Trash2} className="mr-auto" onClick={remove} disabled={saving}>Delete</Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save changes"}</Button>
        </>
      }
    >
      <Notice tone="error">{error}</Notice>
      <div className="grid gap-3 sm:grid-cols-2">
        {sizes && (
          <Field label="Capacity" as="select" value={f.capacity} onChange={set("capacity")}>
            <option value="">Please select ...</option>
            {(f.capacity && !sizes.includes(f.capacity) ? [f.capacity, ...sizes] : sizes).map((s) => <option key={s}>{s}</option>)}
          </Field>
        )}
        <Field label="Brand" value={f.brand} onChange={set("brand")} />
        <Field label="Model" value={f.model} onChange={set("model")} />
        <Field label="S/N" value={f.serialNo} onChange={set("serialNo")} />
        <Field label="Item amount" {...AMOUNT_PROPS} value={f.amount} onChange={set("amount")} />
        <Field label="Description" value={f.description} onChange={set("description")} />
        <Field label="Remarks" as="textarea" rows={2} className="sm:col-span-2" value={f.remarks} onChange={set("remarks")} />
      </div>
    </Modal>
  );
}

function AddOnsTab({ onNotice }) {
  const table = usePaginated((p, s) => componentApi.list(p, s), { initialSort: "addOnId" });
  const [hist, setHist] = useState(null);
  const [edit, setEdit] = useState(null);

  const columns = [
    { key: "addOnId", header: "Add-on ID", sortable: true, render: (r) => <span className="tabular font-medium text-navy-800">{r.addOnId}</span> },
    {
      key: "assetType", header: "Add-on", sortable: true,
      render: (r) => `${r.assetType}${r.capacity ? ` · ${r.capacity}` : ""}`,
      text: (r) => `${r.assetType}${r.capacity ? ` ${r.capacity}` : ""}`,
    },
    { key: "brand", header: "Brand / model", render: (r) => [r.brand, r.model].filter(Boolean).join(" ") || "—", text: (r) => [r.brand, r.model].filter(Boolean).join(" ") },
    { key: "serialNo", header: "S/N" },
    { key: "parentAsset", header: "Installed on", render: (r) => r.parentAsset?.assetId || "—", text: (r) => r.parentAsset?.assetId || "" },
    { key: "originAsset", header: "Origin", render: (r) => r.originAsset?.assetId || "—", text: (r) => r.originAsset?.assetId || "" },
    { key: "status", header: "Status", sortable: true, render: (r) => <StatusBadge status={r.status} />, text: (r) => r.status },
    {
      key: "actions", header: "Actions",
      render: (r) => (
        <div className="flex gap-1.5">
          <IconBtn title="History" tone="solid" icon={History} onClick={() => setHist(r)} />
          <IconBtn title="Edit" tone="soft" icon={Pencil} onClick={() => setEdit(r)} />
        </div>
      ),
    },
  ];

  const getRows = async () =>
    (await componentApi.list({ ...clean(table.filters), search: table.search || undefined, sort: table.sort || undefined, page: 1, limit: 1000 })).data;

  return (
    <>
      <DataTable
        {...table}
        columns={columns}
        searchPlaceholder="Search add-on ID, brand, model, serial..."
        toolbarRight={<ExportButtons title="Add-ons" columns={columns} getRows={getRows} />}
        filters={
          <>
            <FilterSelect value={table.filters.assetType} onChange={(v) => table.setFilter("assetType", v)} options={ADDON_NAMES} placeholder="All add-ons" />
            <FilterSelect value={table.filters.status} onChange={(v) => table.setFilter("status", v)} options={ADDON_STATUSES} placeholder="All statuses" />
          </>
        }
      />
      {hist && <AddOnHistoryModal item={hist} onClose={() => setHist(null)} />}
      {edit && (
        <AddOnEditModal
          item={edit}
          onClose={() => setEdit(null)}
          onSaved={(text) => {
            setEdit(null);
            onNotice({ tone: "success", text });
            table.refetch();
          }}
        />
      )}
    </>
  );
}

/* ---------------- Page ---------------- */
export default function Assets() {
  const table = usePaginated((p, s) => assetApi.list(p, s), {
    initialSort: "assetId",
    initialFilters: { category: "Non-Consumable" },
  });

  const [tab, setTab] = useState("assets");
  const [notice, setNotice] = useState({ tone: "success", text: "" });
  const [historyAsset, setHistoryAsset] = useState(null);
  const [repairAsset, setRepairAsset] = useState(null); // ipadala sa repair
  const [noteAsset, setNoteAsset] = useState(null);     // History Record "Entry"
  const [qrAsset, setQrAsset] = useState(null);
  const [addOnParent, setAddOnParent] = useState(null); // asset | "spare" | null
  const [histKey, setHistKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [parts, setParts] = useState(emptyParts());
  const [nextId, setNextId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!formOpen || editing || !form.assetType) {
      setNextId("");
      return;
    }
    assetApi.nextId(form.assetType).then((r) => setNextId(r.assetId)).catch(() => setNextId(""));
  }, [formOpen, editing, form.assetType]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setSpec = (k) => (e) => setForm((f) => ({ ...f, specs: { ...f.specs, [k]: e.target.value } }));

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY, receivedDate: today(), specs: { ...EMPTY_SPECS } });
    setParts(emptyParts());
    setError("");
    setFormOpen(true);
  };
  const openEdit = async (asset) => {
    // kuhaa ang pinakabag-o (ang RAM / storage / motherboard gi-update gikan sa components)
    let fresh = asset;
    try { fresh = await assetApi.get(asset._id); } catch { /* gamita ang row */ }
    setEditing(fresh);
    setForm(toForm(fresh));
    setError("");
    setFormOpen(true);
  };

  const isComputer = COMPUTER_TYPES.includes(form.assetType);

  const save = async () => {
    if (!form.assetType) return setError("Asset type is required.");
    if (["invoiceDate", "warrantyDate", "receivedDate", "datePurchased"].some((k) => badYear(form[k]))) {
      return setError("Please check the year of the dates.");
    }
    if (!editing) {
      const miss = Object.entries(REQUIRED).filter(([k]) => form[k] === "").map(([, l]) => l);
      if (SPEC_TYPES.includes(form.assetType)) {
        Object.entries(SPEC_REQUIRED).forEach(([k, l]) => { if (!form.specs[k]) miss.push(l); });
      }
      if (miss.length) return setError(`Required: ${miss.join(", ")}`);
      if (isComputer) {
        const pe = partsProblems(parts);
        if (pe) return setError(pe);
      }
    }
    setSaving(true);
    setError("");
    try {
      const payload = toPayload(form);
      if (editing) {
        await assetApi.update(editing._id, payload);
        setNotice({ tone: "success", text: "Asset updated." });
      } else {
        const created = await assetApi.create(payload);
        if (isComputer && countFilled(parts)) {
          const { ok, failed } = await savePartRows(
            { id: created._id, deviceType: created.assetType, company: created.company },
            parts,
            commonFrom(form)
          );
          setNotice(
            failed.length
              ? { tone: "error", text: `${created.assetId} was saved with ${ok} component(s), but ${failed.reduce((n, f) => n + f.left, 0)} failed (${failed[0].msg}). Add them with the puzzle button.` }
              : { tone: "success", text: `${created.assetId} added with ${ok} component(s).` }
          );
        } else {
          setNotice({ tone: "success", text: "Asset added." });
        }
      }
      setFormOpen(false);
      setHistKey((k) => k + 1);
      table.refetch();
    } catch (e) {
      setError(e.message || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (asset) => {
    if (!window.confirm(`Delete ${asset.assetId}? This cannot be undone.`)) return;
    try {
      await assetApi.remove(asset._id);
      setFormOpen(false);
      setNotice({ tone: "success", text: `${asset.assetId} deleted.` });
      table.refetch();
    } catch (e) {
      setError(e.message || "Failed to delete.");
    }
  };

  const sendForRepair = (r) => {
    if (r.status !== "Active") {
      return setNotice({ tone: "error", text: `${r.assetId} is ${r.status}. Only Active assets can be sent for repair.` });
    }
    setRepairAsset(r);
  };

  const columns = [
    { key: "company", header: "Company", sortable: true },
    { key: "assetType", header: "Asset type", sortable: true },
    { key: "assetId", header: "Asset ID", sortable: true, render: (r) => <span className="tabular font-medium text-navy-800">{r.assetId}</span> },
    { key: "brand", header: "Brand", sortable: true },
    { key: "model", header: "Model", sortable: true },
    { key: "serialNo", header: "Serial number" },
    { key: "status", header: "Status", sortable: true, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <IconBtn
            title={r.status === "Active" ? "Send for repair" : `Only Active assets can be sent for repair (now ${r.status})`}
            tone="dark" icon={Wrench} dim={r.status !== "Active"} onClick={() => sendForRepair(r)}
          />
          <IconBtn title="History record" tone="solid" icon={History} onClick={() => setHistoryAsset(r)} />
          <IconBtn title="Edit asset" tone="soft" icon={Pencil} onClick={() => openEdit(r)} />
          {COMPUTER_TYPES.includes(r.assetType) && (
            <IconBtn title="Add-ons (RAM, storage, motherboard...)" tone="gold" icon={Puzzle} onClick={() => setAddOnParent(r)} />
          )}
          <IconBtn title="QR code" tone="outline" icon={QrCode} onClick={() => setQrAsset(r)} />
        </div>
      ),
    },
  ];

  const getRows = async () =>
    (await assetApi.list({ ...clean(table.filters), search: table.search || undefined, sort: table.sort || undefined, page: 1, limit: 1000 })).data;

  const showSpecs = SPEC_TYPES.includes(form.assetType);
  const typeOptions = form.assetType && !ASSET_TYPES.includes(form.assetType) ? [form.assetType, ...ASSET_TYPES] : ASSET_TYPES;
  const companyOptions = form.company && !COMPANIES.includes(form.company) ? [form.company, ...COMPANIES] : COMPANIES;
  const sysOptions = form.specs.systemType && !SYSTEM_TYPES.includes(form.specs.systemType) ? [form.specs.systemType, ...SYSTEM_TYPES] : SYSTEM_TYPES;
  const star = !editing;

  return (
    <>
      <PageHeader
        title="Non-consumable assets"
        description="Equipment that is assigned to employees, departments, or projects."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Puzzle} onClick={() => setAddOnParent("spare")}>Add-on asset</Button>
            <Button icon={Plus} onClick={openAdd}>Add asset</Button>
          </div>
        }
      />
      <Notice tone={notice.tone} onClose={() => setNotice({ ...notice, text: "" })}>{notice.text}</Notice>

      <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
        {[["assets", "Assets"], ["addons", "Add-ons"]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === id ? "border-[#00A651] text-[#006B3C]" : "border-transparent text-slate-500 hover:text-[#003B25]"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "assets" ? (
        <DataTable
          {...table}
          columns={columns}
          searchPlaceholder="Search by asset ID, brand, model, serial..."
          toolbarRight={<ExportButtons title="Non-consumable assets" columns={columns} getRows={getRows} />}
          filters={
            <>
              <FilterSelect value={table.filters.company} onChange={(v) => table.setFilter("company", v)} options={COMPANIES} placeholder="All companies" />
              <FilterSelect value={table.filters.assetType} onChange={(v) => table.setFilter("assetType", v)} options={ASSET_TYPES} placeholder="All types" />
              <FilterSelect value={table.filters.status} onChange={(v) => table.setFilter("status", v)} options={ASSET_STATUSES} placeholder="All statuses" />
            </>
          }
        />
      ) : (
        <AddOnsTab onNotice={setNotice} />
      )}

      <AssetHistoryModal asset={historyAsset} reloadKey={histKey} onClose={() => setHistoryAsset(null)} onAddRecord={(a) => setNoteAsset(a)} />

      <RepairEntryModal
        asset={repairAsset}
        mode="repair"
        onClose={() => setRepairAsset(null)}
        onSaved={(t) => {
          setNotice({ tone: "success", text: `${t.ticketNo} created. ${t.assetCode} is now For Repair.` });
          setHistKey((k) => k + 1);
          table.refetch();
        }}
      />
      <RepairEntryModal
        asset={noteAsset}
        mode="note"
        onClose={() => setNoteAsset(null)}
        onSaved={(t) => {
          setNotice({ tone: "success", text: `${t.ticketNo} was added to the history record.` });
          setHistKey((k) => k + 1);
        }}
      />
      <AssetQrModal asset={qrAsset} onClose={() => setQrAsset(null)} />

      {addOnParent && (
        <AddOnModal
          parent={addOnParent === "spare" ? null : addOnParent}
          onClose={() => setAddOnParent(null)}
          onSaved={(text) => {
            setAddOnParent(null);
            setNotice({ tone: "success", text });
            table.refetch();
          }}
        />
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="xl"
        title={editing ? `Edit ${editing.assetId}` : "Non-consumable item"}
        footer={
          <>
            {editing && (
              <Button variant="danger" icon={Trash2} className="mr-auto" onClick={() => remove(editing)} disabled={saving}>Delete</Button>
            )}
            <Button variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Save"}</Button>
          </>
        }
      >
        <Notice tone="error">{error}</Notice>
        {star && <p className="mb-3 text-xs text-slate-500">Labeled as (*) is a required field.</p>}

        <Section title="Basic information">
          <Field label="Company" required={star} as="select" value={form.company} onChange={set("company")}>
            <option value="">Please select ...</option>
            {companyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </Field>
          <Field label="Asset type" required={star} as="select" value={form.assetType} onChange={set("assetType")} disabled={!!editing}>
            <option value="">Please select ...</option>
            {typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </Field>
          <Field label="Asset ID" value={editing ? editing.assetId : nextId || "Auto-generated"} disabled readOnly />
          <Field label="Brand" required={star} value={form.brand} onChange={set("brand")} />
          <Field label="Model" required={star} value={form.model} onChange={set("model")} />
          <Field label="Serial no." required={star} value={form.serialNo} onChange={set("serialNo")} />
          <div className="sm:col-span-2">
            <Field label="Location" required={star} value={form.location} onChange={set("location")} />
            <p className="mt-1 text-[11px] text-slate-500">
              If office: Company - Department · If project: Company - Project Code - Project Name
            </p>
          </div>
        </Section>

        {showSpecs && (
          <Section title="Specifications (Asset History Record)">
            <Field label="O.S." required={star} value={form.specs.operatingSystem} onChange={setSpec("operatingSystem")} />
            <Field label="System type" required={star} as="select" value={form.specs.systemType} onChange={setSpec("systemType")}>
              <option value="">Please select ...</option>
              {sysOptions.map((s) => <option key={s}>{s}</option>)}
            </Field>
            <Field label="Processor" required={star} value={form.specs.processor} onChange={setSpec("processor")} />

            {!isComputer && (
              <>
                <Field label="RAM" value={form.specs.ram} onChange={setSpec("ram")} />
                <Field label="Hard disk" value={form.specs.hardDisk} onChange={setSpec("hardDisk")} />
                <Field label="Motherboard" value={form.specs.motherboard} onChange={setSpec("motherboard")} />
              </>
            )}
            {isComputer && editing && (
              <>
                <Field label="RAM" value={form.specs.ram} disabled readOnly />
                <Field label="Hard disk" value={form.specs.hardDisk} disabled readOnly />
                <Field label="Motherboard" value={form.specs.motherboard} disabled readOnly />
                <p className="text-[11px] text-slate-500 sm:col-span-2">RAM, hard disk, and motherboard are updated from the add-ons. Use the puzzle button on the asset to add more.</p>
              </>
            )}
            <Field label="Optical disk drive" value={form.specs.opticalDiskDrive} onChange={setSpec("opticalDiskDrive")} />
            <Field label="Card reader" value={form.specs.cardReader} onChange={setSpec("cardReader")} />
            <Field label="Programs installed (software)" as="textarea" rows={2} className="sm:col-span-2" value={form.specs.programsInstalled} onChange={setSpec("programsInstalled")} />
          </Section>
        )}

        {isComputer && !editing && (
          <div className="mb-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Components (add-ons)</h3>
            <p className="mb-2 text-[11px] text-slate-500">
              Pilia ang RAM size ug ibutang ang Quantity (pananglitan 4GB × 4). I-click ang “Add another” kung lahi ang size o brand. Ang empty nga rows dili ma-save.
            </p>
            <PartsEditor parts={parts} setParts={setParts} />
          </div>
        )}

        <Section title="Purchase and receiving">
          <Field label="Received date" required={star} type="date" value={form.receivedDate} onChange={set("receivedDate")} />
          <Field label="Receiving no." value={form.rrNo} onChange={set("rrNo")} />
          <Field label="Supplier" required={star} value={form.supplier} onChange={set("supplier")} />
          <Field label="Purchase no." required={star} value={form.poNo} onChange={set("poNo")} />
          <Field label="Item amount" required={star} {...AMOUNT_PROPS} value={form.amount} onChange={set("amount")} />
          <Field label="RF no." required={star} value={form.rfNo} onChange={set("rfNo")} />
          <Field label="Invoice date" type="date" value={form.invoiceDate} onChange={set("invoiceDate")} />
          <Field label="Invoice no." required={star} value={form.invoiceNo} onChange={set("invoiceNo")} />
          <Field label="Warranty" required={star} type="date" value={form.warrantyDate} onChange={set("warrantyDate")} />
          <Field label="Acumatica RI" value={form.acumaticaRI} onChange={set("acumaticaRI")} />
          <Field label="Date purchased" type="date" value={form.datePurchased} onChange={set("datePurchased")} />
        </Section>

        <Section title="Remarks">
          <Field label="Remarks" as="textarea" rows={2} className="sm:col-span-2" value={form.remarks} onChange={set("remarks")} />
        </Section>
      </Modal>
    </>
  );
}