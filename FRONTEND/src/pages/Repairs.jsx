import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, Check, Cpu, Eye, Plus, Send, Trash2, Undo2, Wrench } from "lucide-react";
import { assetApi, componentApi, repairApi } from "../services/index.js";
import usePaginated from "../hooks/usePaginated.js";
import { useAuth } from "../context/AuthContext.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import Modal from "../components/ui/Modal.jsx";
import Field from "../components/ui/Field.jsx";
import Button from "../components/ui/Button.jsx";
import Notice from "../components/ui/Notice.jsx";
import AssetPicker from "../components/ui/AssetPicker.jsx";
import ExportButtons from "../components/ui/ExportButtons.jsx";
import { fmtDate } from "../utils/format.js";

const COMPUTERS = ["Desktop", "Laptop"];
const today = () => new Date().toISOString().slice(0, 10);
const d10 = (d) => (d ? String(d).slice(0, 10) : "");
const changed = () => window.dispatchEvent(new Event("repairs:changed"));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null));
const userOf = (r) => r.userName || r.reportedBy?.name || "";
const dt = (d) => (d ? fmtDate(d) : "—");
const resultLabel = (o) => (o === "Damaged" ? "Damage" : o || "—");
const partLabel = (c) => `${c.assetType}${c.capacity ? ` · ${c.capacity}` : ""}`;

const Info = ({ label, children }) => (
  <div className="rounded-lg border border-line bg-slate-50 px-3 py-2">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className="mt-0.5 break-words text-sm font-semibold text-navy-800">{children || "—"}</p>
  </div>
);

/* ------------------------------------------------------------------ */
/* Components (Desktop / Laptop): damaged, install, transfer           */
/* ------------------------------------------------------------------ */
function ComponentsPanel({ ticket, editable, onError }) {
  const deviceId = ticket.asset._id;
  const [installed, setInstalled] = useState([]);
  const [spares, setSpares] = useState([]);
  const [changes, setChanges] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");

  const loadInstalled = useCallback(async () => {
    const [i, c] = await Promise.all([componentApi.installed(deviceId), repairApi.components(ticket._id)]);
    setInstalled(i.items);
    setChanges(c);
  }, [deviceId, ticket._id]);

  const loadSpares = useCallback(
    () => componentApi.available({ search: q || undefined }).then((r) => setSpares(r.items)),
    [q]
  );

  useEffect(() => { loadInstalled().catch((e) => onError(e.message)); }, [loadInstalled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!editable) return;
    const t = setTimeout(() => loadSpares().catch((e) => onError(e.message)), 250);
    return () => clearTimeout(t);
  }, [loadSpares, editable]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key, fn) => {
    setBusy(key);
    onError("");
    try {
      await fn();
      await Promise.all([loadInstalled(), editable ? loadSpares() : null]);
    } catch (e) {
      onError(e.message);
    } finally {
      setBusy("");
    }
  };

  const damage = (c) => {
    if (!window.confirm(`Mark ${partLabel(c)} (${c.addOnId}) as Damaged? It will be removed from this device. The other components are not affected.`)) return;
    run(`d${c._id}`, () => componentApi.damage({ componentId: c._id, ticketId: ticket._id }));
  };
  const toStock = (c) => run(`s${c._id}`, () => componentApi.returnToStock({ componentId: c._id, ticketId: ticket._id }));
  const install = (s) => run(`i${s._id}`, () => componentApi.install({ componentId: s._id, deviceId, ticketId: ticket._id }));
  const transfer = (c) => {
    const id = window.prompt(`Transfer ${c.addOnId} to which Desktop/Laptop? Enter its Asset ID (e.g. ICT-DC-000020).`);
    if (!id || !id.trim()) return;
    run(`t${c._id}`, async () => {
      const r = await assetApi.list({ search: id.trim(), limit: 10 });
      const target = r.data.find((a) => a.assetId.toLowerCase() === id.trim().toLowerCase());
      if (!target) throw new Error(`Asset ${id.trim()} was not found.`);
      await componentApi.transfer({ componentId: c._id, toDeviceId: target._id, ticketId: ticket._id });
    });
  };

  const th = "px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500";
  const btn = "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-50";

  return (
    <div className="mb-5 rounded-xl border border-line">
      <h3 className="flex items-center gap-2 border-b border-line bg-[#DDF8E9] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[#006B3C]">
        <Cpu size={14} /> Components of {ticket.assetCode}
      </h3>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead><tr><th className={th}>Component</th><th className={th}>Brand / model</th><th className={th}>Serial no.</th><th className={th}>Description</th><th className={th}>Status</th>{editable && <th className={th}>Action</th>}</tr></thead>
          <tbody className="divide-y divide-line">
            {installed.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-5 text-center text-slate-500">No components are registered on this device.</td></tr>
            ) : installed.map((c) => (
              <tr key={c._id}>
                <td className="px-3 py-2 font-medium">{partLabel(c)}<span className="block text-[11px] font-normal text-slate-500">{c.addOnId}</span></td>
                <td className="px-3 py-2">{[c.brand, c.model].filter(Boolean).join(" ") || "—"}</td>
                <td className="px-3 py-2">{c.serialNo || "—"}</td>
                <td className="px-3 py-2">{c.description || "—"}</td>
                <td className="px-3 py-2"><StatusBadge status={c.status} /></td>
                {editable && (
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <button className={`${btn} border-red-200 bg-red-50 text-red-700`} disabled={!!busy} onClick={() => damage(c)}>Damaged</button>
                      <button className={`${btn} border-sky-200 bg-sky-50 text-sky-700`} disabled={!!busy} onClick={() => transfer(c)}><ArrowRightLeft size={12} /> Transfer</button>
                      <button className={`${btn} border-slate-200 bg-white text-slate-600`} disabled={!!busy} onClick={() => toStock(c)}>To stock</button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editable && (
        <div className="border-t border-line p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Available add-ons (replacement)</p>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search available components..."
              className="w-full rounded-lg border border-line px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none sm:w-64" />
          </div>
          <div className="max-h-48 overflow-y-auto rounded-lg border border-line">
            {spares.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-slate-500">No available components.</p>
            ) : spares.map((s) => (
              <div key={s._id} className="flex items-center gap-3 border-b border-line/70 px-3 py-2 text-sm last:border-0">
                <span className="w-48 shrink-0 font-medium">
                  {partLabel(s)}
                  <span className="block text-[11px] font-normal text-slate-500">
                    {s.addOnId}{s.parentAsset ? ` · on ${s.parentAsset.assetId} (Available)` : s.originAsset ? ` · from ${s.originAsset.assetId}` : ""}
                  </span>
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-600">{[s.brand, s.model, s.description].filter(Boolean).join(" · ") || "—"}</span>
                <button className={`${btn} border-emerald-200 bg-emerald-50 text-emerald-700`} disabled={!!busy} onClick={() => install(s)}>Install</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {changes.length > 0 && (
        <div className="border-t border-line bg-slate-50 px-4 py-2 text-xs text-slate-600">
          <p className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Changes under this ticket</p>
          {changes.map((c) => (
            <p key={c._id}>
              {c.action}: {c.component ? partLabel(c.component) : ""} <span className="tabular">{c.component?.addOnId}</span>
              {c.fromAsset ? ` from ${c.fromAsset.assetId}` : ""}{c.toAsset ? ` to ${c.toAsset.assetId}` : ""}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* New ticket                                                          */
/* ------------------------------------------------------------------ */
function NewTicketModal({ onClose, onCreated }) {
  const [sel, setSel] = useState([]);
  const [problem, setProblem] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const a = sel[0];

  const save = async () => {
    if (!a) return setError("Search and select the Asset ID.");
    if (!problem.trim()) return setError("Problem is required.");
    setSaving(true);
    setError("");
    try {
      const t = await repairApi.create({ asset: a._id, problem: problem.trim(), diagnosis: diagnosis.trim() });
      onCreated(t);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? undefined : onClose}
      size="lg"
      title="New repair ticket"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save ticket"}</Button>
        </>
      }
    >
      <Notice tone="error">{error}</Notice>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Asset ID (Active assets only)</h3>
      <AssetPicker single status="Active" allow={(x) => !x.isAddOn} selected={sel} onChange={setSel} />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="User (from the MR)" value={a ? a.currentUser?.name || "No user assigned" : ""} disabled readOnly />
        <Field label="Ticket number" value="Auto-generated" disabled readOnly />
        <Field label="Problem" required as="textarea" rows={3} className="sm:col-span-2" value={problem} onChange={(e) => setProblem(e.target.value)} />
        <Field label="Diagnosis" as="textarea" rows={2} className="sm:col-span-2" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Diagnose / review                                                   */
/* ------------------------------------------------------------------ */
function DiagnoseModal({ ticketId, isAdmin, userName, onClose, onDone }) {
  const [t, setT] = useState(null);
  const [form, setForm] = useState({ diagnosis: "", solution: "", recommendation: "", dateReceived: "", dateFinished: "", outcome: "" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    repairApi
      .get(ticketId)
      .then((d) => {
        if (!live) return;
        setT(d);
        setForm({
          diagnosis: d.diagnosis || "", solution: d.solution || "", recommendation: d.recommendation || "",
          dateReceived: d10(d.dateReceived), dateFinished: d10(d.dateFinished) || (d.status === "For Repair" ? today() : ""),
          outcome: d.outcome || "",
        });
      })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [ticketId]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const editable = t?.status === "For Repair";
  const canReview = isAdmin && t?.status === "For Release";
  const isComputer = t && COMPUTERS.includes(t.assetType);

  const run = async (key, fn, msg) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      onDone(msg);
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  };

  const save = () => run("save", () => repairApi.update(t._id, form), `${t.ticketNo} saved.`);
  const submit = () => run("submit", () => repairApi.submit(t._id, form), `${t.ticketNo} submitted for release. It now waits for the administrator's approval.`);
  const approve = () => {
    const to = t.outcome === "Damaged" ? "Damaged" : "Active";
    if (!window.confirm(`Approve ${t.ticketNo}? ${t.assetCode} will become ${to}.`)) return;
    run("approve", () => repairApi.approve(t._id), `${t.ticketNo} approved. ${t.assetCode} is now ${to}.`);
  };
  const sendBack = () => {
    const reason = window.prompt("Reason for sending this back to the technician?");
    if (reason === null) return;
    run("back", () => repairApi.sendBack(t._id, reason), `${t.ticketNo} was sent back to the technician.`);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      size="xl"
      title={t ? `${editable ? "Diagnose" : "Repair ticket"} · ${t.ticketNo}` : "Repair ticket"}
      footer={
        !t ? null : editable ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={!!busy}>Cancel</Button>
            <Button variant="secondary" onClick={save} disabled={!!busy}>{busy === "save" ? "Saving..." : "Save"}</Button>
            <Button icon={Send} onClick={submit} disabled={!!busy}>{busy === "submit" ? "Submitting..." : "Submit for release"}</Button>
          </>
        ) : canReview ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={!!busy}>Close</Button>
            <Button variant="secondary" icon={Undo2} onClick={sendBack} disabled={!!busy}>Send back</Button>
            <Button icon={Check} onClick={approve} disabled={!!busy}>{busy === "approve" ? "Approving..." : "Approve"}</Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>Close</Button>
        )
      }
    >
      <Notice tone="error">{error}</Notice>
      {!t ? (
        !error && <p className="py-10 text-center text-sm text-slate-500">Loading...</p>
      ) : (
        <>
          {t.returnReason && t.status === "For Repair" && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Sent back by the administrator: {t.returnReason}</p>
          )}
          {t.status === "For Release" && !isAdmin && (
            <p className="mb-4 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">Submitted. Waiting for the administrator's approval.</p>
          )}
          {canReview && t.outcome === "Damaged" && isComputer && (
            <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              If you approve, the device becomes Damaged and its usable components go back to the Available inventory.
            </p>
          )}

          <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Info label="Asset ID">{t.assetCode}</Info>
            <Info label="Asset type">{t.assetType}</Info>
            <Info label="Company">{t.asset?.company}</Info>
            <Info label="Location">{t.asset?.location}</Info>
            <Info label="Brand">{t.asset?.brand}</Info>
            <Info label="Model">{t.asset?.model}</Info>
            <Info label="Serial no.">{t.asset?.serialNo}</Info>
            <Info label="User">{userOf(t)}</Info>
            <Info label="Ticket number">{t.ticketNo}</Info>
            <Info label="Status"><StatusBadge status={t.status} /></Info>
          </div>

          {isComputer && <ComponentsPanel ticket={t} editable={editable} onError={setError} />}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Problem" as="textarea" rows={2} className="sm:col-span-2" value={t.problem} disabled readOnly />
            <Field label="Diagnosis" required as="textarea" rows={2} className="sm:col-span-2" value={form.diagnosis} onChange={set("diagnosis")} disabled={!editable} />
            <Field label="Solution" required as="textarea" rows={2} value={form.solution} onChange={set("solution")} disabled={!editable} />
            <Field label="Recommendation" as="textarea" rows={2} value={form.recommendation} onChange={set("recommendation")} disabled={!editable} />
            <Field label="Received date" type="date" value={form.dateReceived} onChange={set("dateReceived")} disabled={!editable} />
            <Field label="Repaired date" required type="date" value={form.dateFinished} onChange={set("dateFinished")} disabled={!editable} />
            <Field label="Result (Remarks)" required as="select" value={form.outcome} onChange={set("outcome")} disabled={!editable}>
              <option value="">Please select ...</option>
              <option value="Active">Active</option>
              <option value="Damaged">Damage</option>
            </Field>
            <Field label="Repaired by" value={t.repairedBy || userName || ""} disabled readOnly />
            {t.approvedBy && <Field label="Approved by" value={`${t.approvedBy} · ${dt(t.approvedAt)}`} disabled readOnly />}
          </div>
        </>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function Repairs() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [tab, setTab] = useState("repair");
  const forRepair = usePaginated((p, s) => repairApi.list(p, s), { initialSort: "-dateReceived", initialFilters: { status: "For Repair" } });
  const forRelease = usePaginated((p, s) => repairApi.list(p, s), { initialSort: "-submittedAt", initialFilters: { status: "For Release" } });
  const repaired = usePaginated((p, s) => repairApi.list(p, s), { initialSort: "-dateFinished", initialFilters: { status: "Repaired,Damaged", dateField: "finished" } });

  const [notice, setNotice] = useState({ tone: "success", text: "" });
  const [newOpen, setNewOpen] = useState(false);
  const [openId, setOpenId] = useState(null);

  const say = (text, tone = "success") => setNotice({ tone, text });
  const refetchAll = () => { forRepair.refetch(); forRelease.refetch(); repaired.refetch(); changed(); };
  const act = async (fn, ok) => {
    try {
      await fn();
      say(ok);
      refetchAll();
    } catch (e) {
      say(e.message, "error");
    }
  };

  const col = {
    ticket: { key: "ticketNo", header: "Ticket no.", sortable: true, render: (r) => <span className="tabular font-medium text-navy-800">{r.ticketNo}</span> },
    asset: {
      key: "assetCode", header: "Asset",
      render: (r) => (
        <div>
          <p className="tabular font-medium text-navy-800">{r.assetCode}</p>
          <p className="text-xs text-slate-500">{[r.assetType, r.asset?.brand, r.asset?.model].filter(Boolean).join(" ")}</p>
        </div>
      ),
      text: (r) => `${r.assetCode} ${r.assetType}`,
    },
    user: { key: "userName", header: "User", render: (r) => userOf(r) || "—", text: userOf },
    problem: { key: "problem", header: "Problem", render: (r) => <span className="line-clamp-2 max-w-xs">{r.problem}</span>, text: (r) => r.problem },
    diagnosis: { key: "diagnosis", header: "Diagnosis", render: (r) => <span className="line-clamp-2 max-w-xs">{r.diagnosis || "—"}</span>, text: (r) => r.diagnosis || "" },
    solution: { key: "solution", header: "Solution", render: (r) => <span className="line-clamp-2 max-w-xs">{r.solution || "—"}</span>, text: (r) => r.solution || "" },
    received: { key: "dateReceived", header: "Received", sortable: true, render: (r) => dt(r.dateReceived), text: (r) => dt(r.dateReceived) },
    repairedDate: { key: "dateFinished", header: "Repaired", sortable: true, render: (r) => dt(r.dateFinished), text: (r) => dt(r.dateFinished) },
    submitted: { key: "submittedAt", header: "Submitted", sortable: true, render: (r) => dt(r.submittedAt), text: (r) => dt(r.submittedAt) },
    repairedBy: { key: "repairedBy", header: "Repaired by", render: (r) => r.repairedBy || r.technician || "—", text: (r) => r.repairedBy || r.technician || "" },
    approvedBy: { key: "approvedBy", header: "Approved by", render: (r) => r.approvedBy || r.checkedBy || "—", text: (r) => r.approvedBy || r.checkedBy || "" },
    result: { key: "outcome", header: "Result", render: (r) => resultLabel(r.outcome), text: (r) => resultLabel(r.outcome) },
    status: { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} />, text: (r) => r.status },
  };

  const repairColumns = [
    col.ticket, col.asset, col.user, col.problem, col.received, col.status,
    {
      key: "actions", header: "Actions",
      render: (r) => (
        <div className="flex gap-1">
          <Button icon={Wrench} className="!px-3 !py-1.5" onClick={() => setOpenId(r._id)}>Diagnose</Button>
          <Button variant="ghost" icon={Trash2} className="!px-2 !py-1 text-red-600"
            onClick={() => { if (window.confirm(`Delete ${r.ticketNo}? The asset goes back to Active.`)) act(() => repairApi.remove(r._id), "Ticket deleted."); }}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const releaseColumns = [
    col.ticket, col.asset, col.user, col.problem, col.repairedBy, col.result, col.submitted, col.status,
    {
      key: "actions", header: "Actions",
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="secondary" icon={Eye} className="!px-3 !py-1.5" onClick={() => setOpenId(r._id)}>{isAdmin ? "Review" : "View"}</Button>
          {isAdmin ? (
            <Button icon={Check} className="!px-3 !py-1.5"
              onClick={() => {
                const to = r.outcome === "Damaged" ? "Damaged" : "Active";
                if (window.confirm(`Approve ${r.ticketNo}? ${r.assetCode} will become ${to}.`)) {
                  act(() => repairApi.approve(r._id), `${r.ticketNo} approved. ${r.assetCode} is now ${to}.`);
                }
              }}>
              Approve
            </Button>
          ) : (
            <span className="text-xs text-amber-600">Waiting for approval</span>
          )}
        </div>
      ),
    },
  ];

  const repairedColumns = [
    col.ticket, col.asset, col.user, col.problem, col.diagnosis, col.solution, col.repairedBy, col.received, col.repairedDate, col.result, col.approvedBy, col.status,
    { key: "actions", header: "Actions", render: (r) => <Button variant="secondary" icon={Eye} className="!px-3 !py-1.5" onClick={() => setOpenId(r._id)}>View</Button> },
  ];

  const tabs = {
    repair: { label: "For repair", table: forRepair, columns: repairColumns, title: "For repair tickets", search: "Search ticket, asset, user, problem..." },
    release: { label: "For release", table: forRelease, columns: releaseColumns, title: "Repairs for release", search: "Search ticket, asset, technician..." },
    repaired: { label: "Repaired tickets", table: repaired, columns: repairedColumns, title: "Repaired tickets", search: "Search ticket, asset, diagnosis, solution..." },
  };
  const cur = tabs[tab];
  const t = cur.table;

  const getRows = async () =>
    (await repairApi.list({ ...clean(t.filters), search: t.search || undefined, sort: t.sort || undefined, page: 1, limit: 1000 })).data;

  const dateBox = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-slate-700 focus:border-brand-500 focus:outline-none";

  return (
    <>
      <PageHeader
        title="For repair / diagnose"
        description="Only Active assets can be sent for repair. The technician diagnoses and submits it, and the administrator approves the release."
        actions={<Button icon={Plus} onClick={() => setNewOpen(true)}>New ticket</Button>}
      />
      <Notice tone={notice.tone} onClose={() => setNotice({ ...notice, text: "" })}>{notice.text}</Notice>

      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {Object.entries(tabs).map(([id, x]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === id ? "border-[#00A651] text-[#006B3C]" : "border-transparent text-slate-500 hover:text-[#003B25]"
            }`}>
            {x.label}
            {id === "release" && (forRelease.meta?.total || 0) > 0 && (
              <span className="rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{forRelease.meta.total}</span>
            )}
          </button>
        ))}
      </div>

      <DataTable
        key={tab}
        {...t}
        columns={cur.columns}
        searchPlaceholder={cur.search}
        toolbarRight={<ExportButtons title={cur.title} columns={cur.columns} getRows={getRows} />}
        filters={
          tab === "repaired" ? (
            <>
              <label className="flex items-center gap-1.5 text-sm text-slate-500">From
                <input type="date" className={dateBox} value={t.filters.from || ""} onChange={(e) => t.setFilter("from", e.target.value)} />
              </label>
              <label className="flex items-center gap-1.5 text-sm text-slate-500">To
                <input type="date" className={dateBox} value={t.filters.to || ""} onChange={(e) => t.setFilter("to", e.target.value)} />
              </label>
            </>
          ) : null
        }
      />

      {newOpen && (
        <NewTicketModal
          onClose={() => setNewOpen(false)}
          onCreated={(tk) => {
            setNewOpen(false);
            say(`${tk.ticketNo} created. ${tk.assetCode} is now For Repair.`);
            refetchAll();
          }}
        />
      )}
      {openId && (
        <DiagnoseModal
          ticketId={openId}
          isAdmin={isAdmin}
          userName={user?.name}
          onClose={() => setOpenId(null)}
          onDone={(msg) => {
            setOpenId(null);
            say(msg);
            refetchAll();
          }}
        />
      )}
    </>
  );
}