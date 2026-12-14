import RepairTicket from "../models/RepairTicket.js";
import Asset from "../models/Asset.js";
import ComponentLog from "../models/ComponentLog.js";
import asyncHandler from "../utils/asyncHandler.js";
import httpError from "../utils/httpError.js";

const populate = [
  { path: "asset", select: "assetId assetType brand model serialNo status company location" },
  { path: "reportedBy", select: "name position department" },
];

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SORTABLE = ["dateReceived", "dateFinished", "submittedAt", "approvedAt", "ticketNo", "status", "createdAt"];
const EDITABLE = ["diagnosis", "solution", "recommendation", "dateReceived", "dateStarted", "dateFinished", "remarks", "outcome"];
const OUTCOMES = ["Active", "Damaged"];
const clean = (v) => (v === "" || v === null ? undefined : v);

async function load(id) {
  const t = await RepairTicket.findById(id);
  if (!t) throw httpError(404, "Ticket not found");
  return t;
}

function applyFields(t, body, user) {
  if (body.outcome && !OUTCOMES.includes(body.outcome)) throw httpError(400, "Result must be Active or Damage");
  for (const k of EDITABLE) if (k in body) t[k] = clean(body[k]);
  t.repairedBy = user?.name || t.repairedBy; // ang naka-login nga technician
  t.repairedById = user?._id || t.repairedById;
  t.technician = t.repairedBy;               // aron mosunod ang daan nga exports
}

// GET /repairs?status=For Repair,For Release&from=&to=&dateField=finished&notes=all|only
export const list = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, sort = "-dateReceived", search, status, asset, from, to, notes, dateField } = req.query;

  const filter = {};
  if (notes === "only") filter.isNote = true;
  else if (notes !== "all") filter.isNote = { $ne: true };
  if (status) filter.status = { $in: String(status).split(",").map((s) => s.trim()).filter(Boolean) };
  if (asset) filter.asset = asset;
  if (from || to) {
    const f = dateField === "finished" ? "dateFinished" : "dateReceived";
    filter[f] = {};
    if (from) filter[f].$gte = new Date(from);
    if (to) filter[f].$lte = new Date(new Date(to).setHours(23, 59, 59, 999));
  }
  const q = String(search || "").trim();
  if (q) {
    const rx = new RegExp(escapeRx(q), "i");
    filter.$or = ["ticketNo", "assetCode", "assetType", "problem", "diagnosis", "solution", "recommendation", "repairedBy", "technician", "userName"]
      .map((f) => ({ [f]: rx }));
  }

  const parts = String(sort).split(/[\s,]+/).filter((f) => SORTABLE.includes(f.replace(/^-/, "")));
  if (!parts.some((f) => f.replace(/^-/, "") === "dateReceived")) parts.push("-dateReceived");

  const p = Math.max(parseInt(page, 10) || 1, 1);
  const l = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 1000);

  const [data, total] = await Promise.all([
    RepairTicket.find(filter).sort(parts.join(" ")).skip((p - 1) * l).limit(l).populate(populate).lean(),
    RepairTicket.countDocuments(filter),
  ]);
  res.json({ data, meta: { total, page: p, limit: l, pages: Math.ceil(total / l) || 1 } });
});

export const get = asyncHandler(async (req, res) => {
  const t = await RepairTicket.findById(req.params.id).populate(populate);
  if (!t) throw httpError(404, "Ticket not found");
  res.json(t);
});

// POST /repairs  { asset, problem, diagnosis?, dateReceived? }  |  { asset, isNote:true, problem, remarks?, dateReceived? }
export const create = asyncHandler(async (req, res) => {
  const { asset: assetId, problem, diagnosis, dateReceived, isNote, remarks, solution } = req.body;

  const asset = await Asset.findById(assetId).populate("currentUser", "name");
  if (!asset) throw httpError(404, "Asset not found");
  if (!String(problem || "").trim()) throw httpError(400, isNote ? "Entry text is required" : "Problem is required");

  const base = {
    asset: asset._id,
    assetCode: asset.assetId,
    assetType: asset.assetType,
    reportedBy: asset.currentUser?._id,
    userName: asset.currentUser?.name,
    problem: String(problem).trim(),
    dateReceived: dateReceived || new Date(),
  };

  // History Record "Entry": dugang nga notes, walay epekto sa status sa asset
  if (isNote) {
    if (asset.status === "Disposed") throw httpError(409, "Disposed assets cannot be edited");
    const note = await RepairTicket.create({
      ...base, isNote: true, status: "Repaired", solution: clean(solution), remarks: clean(remarks), checkedBy: req.user?.name,
    });
    await note.populate(populate);
    return res.status(201).json(note);
  }

  if (asset.status !== "Active") {
    throw httpError(409, `Only Active assets can be sent for repair (current status: ${asset.status}).`);
  }
  const open = await RepairTicket.exists({ asset: asset._id, isNote: { $ne: true }, status: { $in: ["For Repair", "For Release"] } });
  if (open) throw httpError(409, "This asset already has an open repair ticket.");

  const ticket = await RepairTicket.create({ ...base, diagnosis: clean(diagnosis), status: "For Repair" });
  asset.status = "For Repair";
  await asset.save();
  await ticket.populate(populate);
  res.status(201).json(ticket);
});

// PUT /repairs/:id   → i-save ang diagnosis (technician). Dili mausab ang status sa asset dinhi.
export const update = asyncHandler(async (req, res) => {
  const t = await load(req.params.id);

  if (t.isNote) {
    for (const k of ["problem", "solution", "remarks", "dateReceived"]) if (k in req.body) t[k] = clean(req.body[k]);
    await t.save();
    await t.populate(populate);
    return res.json(t);
  }

  const isAdmin = req.user?.role === "admin";
  if (t.status !== "For Repair" && !(isAdmin && t.status === "For Release")) {
    throw httpError(409, "This ticket is already submitted. Only an administrator can send it back to the technician.");
  }
  applyFields(t, req.body, req.user);
  await t.save();
  await t.populate(populate);
  res.json(t);
});

// POST /repairs/:id/submit   → For Repair → For Release
export const submitForRelease = asyncHandler(async (req, res) => {
  const t = await load(req.params.id);
  if (t.isNote || t.status !== "For Repair") throw httpError(409, "Only tickets that are For Repair can be submitted.");

  applyFields(t, req.body || {}, req.user);
  const missing = [];
  if (!String(t.diagnosis || "").trim()) missing.push("Diagnosis");
  if (!String(t.solution || "").trim()) missing.push("Solution");
  if (!t.dateFinished) missing.push("Repaired date");
  if (!t.outcome) missing.push("Result (Active or Damage)");
  if (missing.length) throw httpError(400, `Required before submitting: ${missing.join(", ")}`);

  t.status = "For Release";
  t.submittedAt = new Date();
  t.returnReason = undefined;
  await t.save();
  await t.populate(populate);
  res.json(t);
});

// POST /repairs/:id/approve   (admin ra) → Active (Repaired) o Damaged
export const approve = asyncHandler(async (req, res) => {
  const t = await load(req.params.id);
  if (t.isNote || t.status !== "For Release") throw httpError(409, "Only tickets that are For Release can be approved.");

  const outcome = t.outcome === "Damaged" ? "Damaged" : "Active";
  t.status = outcome === "Damaged" ? "Damaged" : "Repaired";
  t.approvedBy = req.user.name;
  t.approvedAt = new Date();
  t.checkedBy = req.user.name;
  if (!t.dateFinished) t.dateFinished = new Date();
  await t.save();

  const asset = await Asset.findById(t.asset);
  if (asset && asset.status === "For Repair") {
    asset.status = outcome; // ang hook sa Asset mo-sync sa components
    await asset.save();
  }
  await t.populate(populate);
  res.json(t);
});

// POST /repairs/:id/return  { reason }   (admin ra) → ibalik sa technician
export const returnToTechnician = asyncHandler(async (req, res) => {
  const t = await load(req.params.id);
  if (t.isNote || t.status !== "For Release") throw httpError(409, "Only tickets that are For Release can be sent back.");
  t.status = "For Repair";
  t.returnReason = String(req.body.reason || "").trim() || "Please review the repair details.";
  t.submittedAt = undefined;
  await t.save();
  await t.populate(populate);
  res.json(t);
});

// Ang open ticket ra ang pwede i-delete. Ang submitted/repaired nagpabilin sa history.
export const remove = asyncHandler(async (req, res) => {
  const t = await load(req.params.id);
  if (!t.isNote && t.status !== "For Repair") {
    throw httpError(409, "Only open (For Repair) tickets can be deleted. Submitted and repaired tickets stay in the history.");
  }
  await t.deleteOne();
  if (!t.isNote) {
    const stillOpen = await RepairTicket.exists({ asset: t.asset, isNote: { $ne: true }, status: { $in: ["For Repair", "For Release"] } });
    const asset = await Asset.findById(t.asset);
    if (asset && asset.status === "For Repair" && !stillOpen) {
      asset.status = "Active";
      await asset.save();
    }
  }
  res.json({ message: "Ticket deleted" });
});

// GET /repairs/:id/components → mga component nga giusab sa ilalom niini nga ticket
export const components = asyncHandler(async (req, res) => {
  res.json(
    await ComponentLog.find({ ticket: req.params.id })
      .populate("component", "addOnId assetType capacity brand model")
      .populate("fromAsset", "assetId")
      .populate("toAsset", "assetId")
      .sort("date")
      .lean()
  );
});