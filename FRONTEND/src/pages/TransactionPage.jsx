import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Eye, EyeOff, Loader2, Save, Search, Trash2, X } from "lucide-react";
import { assetApi, employeeApi, transactionApi } from "../services/index.js";
import usePaginated from "../hooks/usePaginated.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import FilterSelect from "../components/ui/FilterSelect.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { ASSET_TYPES, COMPANIES, DOCUMENT_TYPES } from "../utils/constants.js";
import { fmtDate, TXN_LABELS } from "../utils/format.js";

const today = () => new Date().toISOString().slice(0, 10);
const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-[#00A651] focus:outline-none focus:ring-4 focus:ring-[#00A651]/15";
const labelCls = "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600";
const btn = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0";
const btnGreen = `${btn} bg-gradient-to-r from-[#006B3C] to-[#00A651] shadow-[#00A651]/25`;
const btnRed = `${btn} bg-red-600 hover:bg-red-700 shadow-red-600/25`;
const btnBlue = `${btn} bg-sky-600 hover:bg-sky-700 shadow-sky-600/25`;

function Card({ title, children, className = "" }) {
  return (
    <section className={`rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] ${className}`}>
      <h2 className="border-b border-line px-5 py-3.5 text-sm font-bold uppercase tracking-wide text-[#006B3C]">{title}</h2>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Msg({ msg, onClose }) {
  if (!msg?.text) return null;
  const ok = msg.tone === "success";
  return (
    <div className={`mb-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${ok ? "bg-[#DDF8E9] text-[#006B3C]" : "bg-red-50 text-red-700"}`} role={ok ? "status" : "alert"}>
      {ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" />}
      <span className="flex-1">{msg.text}</span>
      <button onClick={onClose} aria-label="Dismiss"><X size={16} /></button>
    </div>
  );
}

function useEmployees() {
  const [list, setList] = useState([]);
  useEffect(() => {
    employeeApi.list({ limit: 1000, sort: "name" }).then((r) => setList(r.data)).catch(() => {});
  }, []);
  return list;
}

/* Table sa assets nga pilion (checkbox), naay Select Asset Type */
function SelectableAssets({ title, base, allow, picked, setPicked, statusColumn, statusFilter, refreshKey }) {
  const table = usePaginated((p, s) => assetApi.list(p, s), { initialSort: "assetType", initialFilters: base });
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (refreshKey) table.refetch();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const firstStatus = useRef(true);
  useEffect(() => {
    if (firstStatus.current) { firstStatus.current = false; return; }
    if (statusFilter !== undefined) table.setFilter("status", statusFilter);
  }, [statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = allow ? table.rows.filter(allow) : table.rows;
  const isOn = (a) => picked.some((p) => p._id === a._id);
  const toggle = (a) => setPicked(isOn(a) ? picked.filter((p) => p._id !== a._id) : [...picked, a]);

  const columns = [
    { key: "pick", header: "", render: (r) => <input type="checkbox" checked={isOn(r)} onChange={() => toggle(r)} className="h-4 w-4 accent-[#00A651]" aria-label={`Select ${r.assetId}`} /> },
    { key: "assetType", header: "Type", sortable: true },
    { key: "assetId", header: "Asset ID", sortable: true, render: (r) => <span className="tabular font-medium text-[#003B25]">{r.assetId}</span> },
    { key: "brand", header: "Brand", sortable: true },
    { key: "model", header: "Model", sortable: true },
    { key: "serialNo", header: "Serial Number" },
    ...(statusColumn ? [{ key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> }] : []),
  ];

  return (
    <Card title={title}>
      <DataTable
        {...table}
        rows={rows}
        columns={columns}
        searchPlaceholder="Search asset ID, brand, model, serial..."
        filters={<FilterSelect value={table.filters.assetType} onChange={(v) => table.setFilter("assetType", v)} options={ASSET_TYPES} placeholder="Select asset type ..." />}
      />
      <p className="mt-3 text-xs text-slate-500">{picked.length} selected</p>
    </Card>
  );
}

/* Pending / rejected checkouts (Assign / Deploy) */
function CheckoutTable({ refreshKey, onChanged, isAdmin, setMsg }) {
  const table = usePaginated((p, s) => transactionApi.list(p, s), {
    initialSort: "-date",
    initialFilters: { type: "Deploy", status: "Pending" },
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    table.refetch();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn, ok) => {
    try {
      await fn();
      setMsg({ tone: "success", text: ok });
      table.refetch();
      onChanged();
    } catch (e) {
      setMsg({ tone: "error", text: e.message });
    }
  };

  const columns = [
    { key: "transactionNo", header: "Transaction no.", sortable: true, render: (r) => <span className="tabular font-medium text-[#003B25]">{r.transactionNo}</span> },
    { key: "documentNo", header: "Document", render: (r) => [r.documentType, r.documentNo].filter(Boolean).join(" · ") || "—" },
    { key: "company", header: "Company", render: (r) => r.company || "—" },
    { key: "date", header: "Date", sortable: true, render: (r) => fmtDate(r.date) },
    { key: "employee", header: "Employee", render: (r) => r.employeeSnapshot?.name || "—" },
    { key: "items", header: "Assets", render: (r) => r.items?.map((i) => i.asset?.assetId).filter(Boolean).join(", ") || "—" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    {
      key: "actions", header: "Actions",
      render: (r) =>
        r.status === "Completed" ? (
          <span className="text-xs text-slate-400">Permanent record</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {isAdmin && r.status === "Pending" && (
              <>
                <button className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  onClick={() => act(() => transactionApi.complete(r._id), `${r.transactionNo} approved. Assets are now deployed.`)}>
                  <Check size={13} /> Complete
                </button>
                <button className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                  onClick={() => {
                    const reason = window.prompt("Reason for rejection?");
                    if (reason !== null) act(() => transactionApi.reject(r._id, reason), `${r.transactionNo} rejected.`);
                  }}>
                  <X size={13} /> Reject
                </button>
              </>
            )}
            <button className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
              onClick={() => { if (window.confirm(`Delete ${r.transactionNo}?`)) act(() => transactionApi.remove(r._id), "Request deleted."); }}>
              <Trash2 size={13} /> Delete
            </button>
          </div>
        ),
    },
  ];

  return (
    <Card title="Checkout requests" className="mt-5">
      {!isAdmin && <p className="mb-3 text-xs text-slate-500">Only an administrator can approve or reject a checkout request.</p>}
      <DataTable
        {...table}
        columns={columns}
        searchPlaceholder="Search transaction no., employee, document..."
        filters={<FilterSelect value={table.filters.status} onChange={(v) => table.setFilter("status", v)} options={["Pending", "Rejected", "Completed"]} placeholder="All statuses" />}
      />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* ASSIGN / DEPLOY                                                     */
/* ------------------------------------------------------------------ */
function DeployPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const employees = useEmployees();
  const [form, setForm] = useState({ documentType: "", documentNo: "", company: "", employee: "", location: "" });
  const [locTouched, setLocTouched] = useState(false);
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [showPending, setShowPending] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const suggest = (company, empId) => {
    const e = employees.find((x) => x._id === empId);
    return [company, e?.department].filter(Boolean).join(" - ");
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const onCompany = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, company: v, location: locTouched ? f.location : suggest(v, f.employee) }));
  };
  const onEmployee = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, employee: v, location: locTouched ? f.location : suggest(f.company, v) }));
  };

  const submit = async () => {
    setMsg(null);
    if (!form.documentType) return setMsg({ tone: "error", text: "Select the document type." });
    if (!form.company) return setMsg({ tone: "error", text: "Select the company." });
    if (!form.employee) return setMsg({ tone: "error", text: "Select the employee." });
    if (!picked.length) return setMsg({ tone: "error", text: "Select at least one asset to assign." });

    setSaving(true);
    try {
      const txn = await transactionApi.create({
        type: "Deploy",
        documentType: form.documentType,
        documentNo: form.documentNo || undefined,
        company: form.company,
        employee: form.employee,
        location: form.location || undefined,
        items: picked.map((a) => ({ asset: a._id, qty: 1 })),
        autoComplete: false,
      });
      setMsg({ tone: "success", text: `${txn.transactionNo} submitted for approval.` });
      setPicked([]);
      setForm({ documentType: "", documentNo: "", company: "", employee: "", location: "" });
      setLocTouched(false);
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setMsg({ tone: "error", text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Assign / deploy" description="Request equipment for checkout. An administrator approves the request before the assets become Active." />
      <Msg msg={msg} onClose={() => setMsg(null)} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <Card title="Deployment details">
            <div className="space-y-4">
              <div>
                <label className={labelCls}>Document type</label>
                <select className={inputCls} value={form.documentType} onChange={set("documentType")}>
                  <option value="">Please select...</option>
                  {DOCUMENT_TYPES.map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Document number</label>
                <input className={inputCls} value={form.documentNo} onChange={set("documentNo")} />
              </div>
              <div>
                <label className={labelCls}>Company</label>
                <select className={inputCls} value={form.company} onChange={onCompany}>
                  <option value="">Please select ...</option>
                  {COMPANIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Employee</label>
                <select className={inputCls} value={form.employee} onChange={onEmployee}>
                  <option value="">Please select...</option>
                  {employees.map((e) => <option key={e._id} value={e._id}>{e.name}{e.position ? ` · ${e.position}` : ""}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Location / department</label>
                <input className={inputCls} value={form.location} onChange={(e) => { setLocTouched(true); set("location")(e); }} />
                <p className="mt-2 text-[11px] text-slate-500">If office: Company - Department</p>
                <p className="text-[11px] text-slate-500">If project: Company - Project Code - Project Name</p>
              </div>
              <button className={btnGreen} onClick={submit} disabled={saving}>
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Request asset for checkout
              </button>
            </div>
          </Card>

          <div className="mt-5 rounded-xl border border-dashed border-line p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-red-600">Show all pending and rejected checkouts</p>
            <button className={btnBlue} onClick={() => setShowPending((s) => !s)}>
              {showPending ? <EyeOff size={16} /> : <Eye size={16} />} {showPending ? "Hide" : "Show"} pending checkouts
            </button>
          </div>
        </div>

        <SelectableAssets
          title="Assign available asset / s"
          base={{ category: "Non-Consumable", status: "Available", isAddOn: "false" }}
          picked={picked}
          setPicked={setPicked}
          refreshKey={refreshKey}
        />
      </div>

      {showPending && <CheckoutTable refreshKey={refreshKey} isAdmin={isAdmin} setMsg={setMsg} onChanged={() => setRefreshKey((k) => k + 1)} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* RETURN / TURN OVER                                                  */
/* ------------------------------------------------------------------ */
function ReturnPage() {
  const employees = useEmployees();
  const [type, setType] = useState("Return");
  const [ticket, setTicket] = useState("");
  const [employee, setEmployee] = useState("");
  const [rows, setRows] = useState(null);
  const [picked, setPicked] = useState({});
  const [cond, setCond] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const search = async () => {
    setMsg(null);
    if (!employee && !ticket.trim()) return setMsg({ tone: "error", text: "Select an employee or enter a ticket number." });
    setLoading(true);
    try {
      const params = { type: "Deploy", status: "Completed", limit: 1000, sort: "-date" };
      if (employee) params.employee = employee;
      if (ticket.trim()) params.search = ticket.trim();
      const res = await transactionApi.list(params);
      const map = new Map();
      res.data.forEach((t) =>
        t.items.forEach((i) => {
          const a = i.asset;
          if (!a || a.category === "Consumable" || a.status !== "Active") return;
          if (employee && String(a.currentUser) !== String(employee)) return;
          if (!map.has(a._id)) map.set(a._id, { asset: a, date: t.date, txnNo: t.transactionNo, employeeId: t.employee?._id });
        })
      );
      setRows([...map.values()]);
      setPicked({});
      setCond({});
    } catch (e) {
      setMsg({ tone: "error", text: e.message });
    } finally {
      setLoading(false);
    }
  };

  const sel = (rows || []).filter((r) => picked[r.asset._id]);
  const allOn = rows?.length > 0 && sel.length === rows.length;

  const submit = async () => {
    setMsg(null);
    if (!sel.length) return setMsg({ tone: "error", text: "Select at least one asset to return." });
    setSaving(true);
    try {
      const txn = await transactionApi.create({
        type,
        employee: employee || sel[0].employeeId || undefined,
        ticketNo: ticket.trim() || undefined,
        items: sel.map((r) => ({ asset: r.asset._id, qty: 1, condition: cond[r.asset._id] || "Good" })),
        autoComplete: true,
      });
      setMsg({ tone: "success", text: `${txn.transactionNo} completed. Asset status updated.` });
      await search();
    } catch (e) {
      setMsg({ tone: "error", text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Return / turn over assets" description="Process returned equipment. Good items become Available; damaged items become Damaged." />
      <Msg msg={msg} onClose={() => setMsg(null)} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card title="Turn over assets">
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="Return">{TXN_LABELS.Return || "Return"}</option>
                <option value="TurnOver">{TXN_LABELS.TurnOver || "Turn over"}</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Ticket number</label>
              <input className={inputCls} value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="e.g. MR-2026-00001" />
            </div>
            <div>
              <label className={labelCls}>Employee</label>
              <select className={inputCls} value={employee} onChange={(e) => setEmployee(e.target.value)}>
                <option value="">Please select...</option>
                {employees.map((e) => <option key={e._id} value={e._id}>{e.name}{e.position ? ` · ${e.position}` : ""}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={btnBlue} onClick={search} disabled={loading}>
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Search
              </button>
              <button className={btnGreen} onClick={submit} disabled={saving || !sel.length}>
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Return
              </button>
            </div>
          </div>
        </Card>

        <Card title="Deployed assets">
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input type="checkbox" className="h-4 w-4 accent-[#00A651]" checked={!!allOn}
                      onChange={(e) => setPicked(e.target.checked ? Object.fromEntries(rows.map((r) => [r.asset._id, true])) : {})} aria-label="Select all" />
                  </th>
                  {["Date Deployed", "Asset Type", "Asset ID", "Brand", "Model", "Serial Number", "Condition"].map((h) => (
                    <th key={h} className="px-3 py-3 text-left font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows === null ? (
                  <tr><td colSpan={8} className="py-12 text-center text-slate-500">Select an employee or enter a ticket number, then click Search.</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={8} className="py-12 text-center text-slate-500">No deployed assets found.</td></tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.asset._id} className="hover:bg-[#F8FAFC]">
                      <td className="px-3 py-3">
                        <input type="checkbox" className="h-4 w-4 accent-[#00A651]" checked={!!picked[r.asset._id]}
                          onChange={(e) => setPicked((p) => ({ ...p, [r.asset._id]: e.target.checked }))} aria-label={`Select ${r.asset.assetId}`} />
                      </td>
                      <td className="px-3 py-3">{fmtDate(r.date)}</td>
                      <td className="px-3 py-3">{r.asset.assetType}</td>
                      <td className="tabular px-3 py-3 font-medium text-[#003B25]">{r.asset.assetId}</td>
                      <td className="px-3 py-3">{r.asset.brand || "—"}</td>
                      <td className="px-3 py-3">{r.asset.model || "—"}</td>
                      <td className="px-3 py-3">{r.asset.serialNo || "—"}</td>
                      <td className="px-3 py-3">
                        <select className="rounded-lg border border-slate-200 px-2 py-1 text-xs" value={cond[r.asset._id] || "Good"}
                          onChange={(e) => setCond((c) => ({ ...c, [r.asset._id]: e.target.value }))}>
                          <option value="Good">Good</option>
                          <option value="Damaged">Damaged</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">{sel.length} selected</p>
        </Card>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* FOR DISPOSAL                                                        */
/* ------------------------------------------------------------------ */
function DisposalPage() {
  const [taskNo, setTaskNo] = useState("");
  const [date, setDate] = useState(today());
  const [picked, setPicked] = useState([]);
  const [means, setMeans] = useState({});
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const submit = async () => {
    setMsg(null);
    if (!taskNo.trim()) return setMsg({ tone: "error", text: "Task number is required." });
    if (!date) return setMsg({ tone: "error", text: "Date of disposal is required." });
    if (!picked.length) return setMsg({ tone: "error", text: "Select at least one asset to dispose." });
    if (!window.confirm(`Dispose ${picked.length} asset(s)? Disposed assets cannot be used again.`)) return;

    setSaving(true);
    try {
      const txn = await transactionApi.create({
        type: "Disposal",
        date,
        disposalDate: date,
        taskNo: taskNo.trim(),
        items: picked.map((a) => ({ asset: a._id, qty: 1, meansOfDisposal: means[a._id] || undefined })),
        autoComplete: true,
      });
      setMsg({ tone: "success", text: `${txn.transactionNo} completed. ${picked.length} asset(s) disposed.` });
      setPicked([]);
      setMeans({});
      setTaskNo("");
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setMsg({ tone: "error", text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="For disposal of assets" description="Record disposal. Disposed assets stay in the history and cannot be used again." />
      <Msg msg={msg} onClose={() => setMsg(null)} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <Card title="Disposal details">
            <div className="space-y-4">
              <div>
                <label className={labelCls}>Task number</label>
                <input className={inputCls} value={taskNo} onChange={(e) => setTaskNo(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Date of disposal</label>
                <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <button className={btnRed} onClick={submit} disabled={saving}>
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Dispose
              </button>
            </div>

            {picked.length > 0 && (
              <div className="mt-5 space-y-2 border-t border-line pt-4">
                <p className={labelCls}>Means of disposal (optional)</p>
                {picked.map((a) => (
                  <div key={a._id} className="flex items-center gap-2 text-sm">
                    <span className="tabular w-28 shrink-0 font-medium text-[#003B25]">{a.assetId}</span>
                    <input className={`${inputCls} !py-1.5`} placeholder="e.g. Sold, Donated, Scrapped" value={means[a._id] || ""}
                      onChange={(e) => setMeans((m) => ({ ...m, [a._id]: e.target.value }))} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <button className={`${btnBlue} mt-5`} onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Show damaged assets only" : "Not on the list ?"}
          </button>
          {showAll && <p className="mt-2 text-[11px] text-slate-500">Showing every asset that is not currently deployed or already disposed.</p>}
        </div>

        <SelectableAssets
          title="Assets for disposal"
          base={{ category: "Non-Consumable", status: "Damaged", isAddOn: "false" }}
          statusFilter={showAll ? "" : "Damaged"}
          allow={(a) => !["Active", "Disposed"].includes(a.status)}
          statusColumn
          picked={picked}
          setPicked={setPicked}
          refreshKey={refreshKey}
        />
      </div>
    </>
  );
}

export default function TransactionPage({ mode }) {
  if (mode === "return") return <ReturnPage />;
  if (mode === "disposal") return <DisposalPage />;
  return <DeployPage />;
}