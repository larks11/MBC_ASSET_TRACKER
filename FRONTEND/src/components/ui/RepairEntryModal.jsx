import { useEffect, useState } from "react";
import { repairApi } from "../../services/index.js";
import Modal from "./Modal.jsx";
import Field from "./Field.jsx";
import Button from "./Button.jsx";
import Notice from "./Notice.jsx";

const today = () => new Date().toISOString().slice(0, 10);

// mode "repair": ipadala sa repair (Active nga asset ra). mode "note": dugang nga entry sa History Record.
export default function RepairEntryModal({ asset, mode = "repair", onClose, onSaved }) {
  const isNote = mode === "note";
  const [text, setText] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [remarks, setRemarks] = useState("");
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (asset) {
      setText("");
      setDiagnosis("");
      setRemarks("");
      setDate(today());
      setError("");
    }
  }, [asset?._id, mode]);

  const blocked = !!asset && !isNote && asset.status !== "Active";

  const save = async () => {
    if (!text.trim()) return setError(isNote ? "Entry is required." : "Problem is required.");
    setSaving(true);
    setError("");
    try {
      const payload = isNote
        ? { asset: asset._id, isNote: true, problem: text.trim(), remarks: remarks.trim(), dateReceived: date }
        : { asset: asset._id, problem: text.trim(), diagnosis: diagnosis.trim() };
      const ticket = await repairApi.create(payload);
      window.dispatchEvent(new Event("repairs:changed"));
      onSaved?.(ticket);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!asset}
      onClose={onClose}
      title={asset ? `${isNote ? "Entry record" : "Send for repair"} · ${asset.assetId}` : ""}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || blocked}>{saving ? "Saving..." : isNote ? "Save entry" : "Save ticket"}</Button>
        </>
      }
    >
      <Notice tone="error">{blocked ? `Only Active assets can be sent for repair. This asset is ${asset.status}.` : error}</Notice>

      {isNote ? (
        <>
          <p className="mb-4 text-sm text-slate-600">
            Use this for extra notes or remarks in the History Record. It does not change the status of the asset.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Field label="Checked by" value="Automatic (logged-in user)" disabled readOnly />
            <Field label="Entry / note" required as="textarea" rows={3} className="sm:col-span-2" value={text} onChange={(e) => setText(e.target.value)} />
            <Field label="Remarks" as="textarea" rows={2} className="sm:col-span-2" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-600">
            The ticket number is generated automatically and the user is loaded from the Memorandum Receipt.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Asset ID" value={asset?.assetId || ""} disabled readOnly />
            <Field label="User" value={asset?.currentUser?.name || "—"} disabled readOnly />
            <Field label="Ticket number" value="Auto-generated" disabled readOnly />
            <Field label="Status" value="For Repair" disabled readOnly />
            <Field label="Problem" required as="textarea" rows={3} className="sm:col-span-2" value={text} onChange={(e) => setText(e.target.value)} />
            <Field label="Diagnosis" as="textarea" rows={2} className="sm:col-span-2" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
          </div>
        </>
      )}
    </Modal>
  );
}