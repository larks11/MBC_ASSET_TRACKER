import Asset from "../models/Asset.js";
import AddOn from "../models/AddOn.js";
import ComponentLog from "../models/ComponentLog.js";
import RepairTicket from "../models/RepairTicket.js";
import crud from "./crudFactory.js";
import asyncHandler from "../utils/asyncHandler.js";
import httpError from "../utils/httpError.js";
import { ADDON_NAMES } from "../constants/index.js";

const COMPUTERS = ["Desktop", "Laptop"];
const needsCapacity = (t) => t === "RAM" || t.startsWith("Internal Storage");
const FIELDS = [
  "capacity", "brand", "model", "serialNo", "description", "amount", "company", "rfNo", "poNo", "supplier",
  "invoiceNo", "invoiceDate", "rrNo", "receivedDate", "warrantyDate", "remarks",
];
const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pick = (b) => Object.fromEntries(FIELDS.filter((k) => k in b).map((k) => [k, b[k] === "" ? undefined : b[k]]));

const POP = [
  { path: "parentAsset", select: "assetId assetType status" },
  { path: "originAsset", select: "assetId" },
];
const LOG_POP = [
  { path: "component", select: "addOnId assetType capacity brand model" },
  { path: "fromAsset", select: "assetId assetType" },
  { path: "toAsset", select: "assetId assetType" },
];

const base = crud(AddOn, {
  searchFields: ["addOnId", "assetType", "capacity", "brand", "model", "serialNo", "description"],
  filterFields: ["status", "assetType", "parentAsset", "company"],
  populate: POP,
  defaultSort: "addOnId",
});
export const list = base.list;

async function getComponent(id) {
  const c = await AddOn.findById(id);
  if (!c) throw httpError(404, "Component not found");
  return c;
}
async function getDevice(id) {
  const d = await Asset.findById(id);
  if (!d || !COMPUTERS.includes(d.assetType)) throw httpError(400, "Select a Desktop or Laptop");
  return d;
}
// Ang pag-usab sa component sa device kinahanglan naa sa ilalom sa open nga For Repair ticket
async function openTicketFor(ticketId, deviceId) {
  if (!ticketId) throw httpError(400, "Open the repair ticket (Diagnose) first. Component changes are recorded against a ticket.");
  const t = await RepairTicket.findById(ticketId);
  if (!t || t.isNote) throw httpError(404, "Ticket not found");
  if (String(t.asset) !== String(deviceId)) throw httpError(400, "This ticket belongs to a different device.");
  if (t.status !== "For Repair") throw httpError(409, "This ticket is already submitted for release.");
  return { ticket: t._id, ticketNo: t.ticketNo };
}
const addLog = (req, data) => ComponentLog.create({ ...data, by: req.user?.name });

// I-update ang RAM / Hard disk / Motherboard sa device (06F2) gikan sa mga naka-install nga components
async function refreshSpecs(deviceId) {
  if (!deviceId) return;
  const parts = await AddOn.find({ parentAsset: deviceId, status: { $ne: "Damaged" } }).sort("addOnId").lean();
  const sizes = (l) => l.map((p) => p.capacity || [p.brand, p.model].filter(Boolean).join(" ")).filter(Boolean).join(" + ");
  const set = {};
  const ram = parts.filter((p) => p.assetType === "RAM");
  const disk = parts.filter((p) => p.assetType.startsWith("Internal Storage"));
  const mb = parts.filter((p) => p.assetType === "Motherboard");
  if (ram.length) set["specs.ram"] = sizes(ram);
  if (disk.length) set["specs.hardDisk"] = sizes(disk);
  if (mb.length) set["specs.motherboard"] = mb.map((p) => [p.brand, p.model].filter(Boolean).join(" ")).filter(Boolean).join(" + ");
  if (Object.keys(set).length) await Asset.updateOne({ _id: deviceId }, { $set: set });
}

// POST /components   (parentAsset = i-install diretso, o walay parentAsset = available nga spare)
export const create = asyncHandler(async (req, res) => {
  const b = req.body;
  const type = String(b.assetType || "");
  if (!ADDON_NAMES.includes(type)) throw httpError(400, "Select a valid add-on name");
  if (needsCapacity(type) && !String(b.capacity || "").trim()) throw httpError(400, `${type}: capacity is required`);
  if (b.amount !== undefined && b.amount !== "" && b.amount !== null && !(Number(b.amount) >= 0)) {
    throw httpError(400, "Item amount must be 0 or higher");
  }
  const parent = b.parentAsset ? await getDevice(b.parentAsset) : null;

  const data = pick(b);
  if (data.amount !== undefined) data.amount = Number(data.amount);

  const doc = await AddOn.create({
    ...data,
    assetType: type,
    company: parent?.company || data.company || "MAC",
    parentAsset: parent?._id ?? null,
    originAsset: parent?._id ?? null,
    status: parent ? (["Active", "Available"].includes(parent.status) ? parent.status : "Active") : "Available",
  });
  await addLog(req, {
    component: doc._id,
    action: parent ? "Installed" : "Registered",
    toAsset: parent?._id ?? null,
    note: parent ? "Added as an add-on of the device" : "Added to the available inventory",
  });
  if (parent) await refreshSpecs(parent._id);
  await doc.populate(POP);
  res.status(201).json(doc);
});

// PUT /components/:id   (details ra; dili mausab ang status o device)
export const update = asyncHandler(async (req, res) => {
  const c = await getComponent(req.params.id);
  const data = pick(req.body);
  delete data.company;
  if ("amount" in data && data.amount !== undefined) {
    data.amount = Number(data.amount);
    if (!(data.amount >= 0)) throw httpError(400, "Item amount must be 0 or higher");
  }
  if (needsCapacity(c.assetType) && "capacity" in data && !data.capacity) throw httpError(400, "Capacity is required");
  c.set(data);
  await c.save();
  if (c.parentAsset) await refreshSpecs(c.parentAsset);
  await c.populate(POP);
  res.json(c);
});

// DELETE /components/:id   (dili pwede kung naka-install o naay repair history)
export const remove = asyncHandler(async (req, res) => {
  const c = await getComponent(req.params.id);
  if (c.parentAsset) throw httpError(409, "This component is installed on a device. Remove it from the device first.");
  if (await ComponentLog.exists({ component: c._id, ticket: { $ne: null } })) {
    throw httpError(409, "This component has repair history. Keep it as Damaged instead of deleting it.");
  }
  await ComponentLog.deleteMany({ component: c._id });
  await c.deleteOne();
  res.json({ message: "Component deleted" });
});

// GET /components/device/:id → mga component nga naka-install sa device
export const installed = asyncHandler(async (req, res) => {
  const device = await getDevice(req.params.id);
  const items = await AddOn.find({ parentAsset: device._id })
    .populate("originAsset", "assetId")
    .sort("assetType addOnId")
    .lean();
  res.json({ device: { _id: device._id, assetId: device.assetId, assetType: device.assetType }, items });
});

// GET /components/available?search=&assetType=
// Available nga components: mga spare, ug ang mga naka-install sa Available nga device
export const available = asyncHandler(async (req, res) => {
  const { search, assetType } = req.query;
  const filter = { status: "Available" };
  if (assetType) filter.assetType = assetType;
  const q = String(search || "").trim();
  if (q) {
    const rx = new RegExp(escapeRx(q), "i");
    filter.$or = ["addOnId", "assetType", "capacity", "brand", "model", "serialNo", "description"].map((f) => ({ [f]: rx }));
  }
  let items = await AddOn.find(filter)
    .populate("parentAsset", "assetId assetType status")
    .populate("originAsset", "assetId")
    .sort("assetType addOnId")
    .limit(300)
    .lean();
  items = items.filter((c) => !c.parentAsset || c.parentAsset.status === "Available");
  res.json({ items: items.slice(0, 200) });
});

// POST /components/damage  { componentId, ticketId?, note? }
export const markDamaged = asyncHandler(async (req, res) => {
  const { componentId, ticketId, note } = req.body;
  const c = await getComponent(componentId);
  if (c.status === "Damaged") throw httpError(409, "This component is already marked as Damaged.");

  const ref = c.parentAsset ? await openTicketFor(ticketId, c.parentAsset) : {};
  const from = c.parentAsset;
  c.status = "Damaged";
  c.parentAsset = null; // matangtang sa device. Ang ubang components dili maapektuhan.
  await c.save();
  await addLog(req, { component: c._id, action: "Damaged", fromAsset: from, ...ref, note });
  if (from) await refreshSpecs(from);
  res.json(c);
});

// POST /components/install  { componentId, deviceId, ticketId, note? }
export const install = asyncHandler(async (req, res) => {
  const { componentId, deviceId, ticketId, note } = req.body;
  const c = await getComponent(componentId);
  if (c.status !== "Available") throw httpError(409, "This component is not available.");

  let from = null;
  if (c.parentAsset) {
    const holder = await Asset.findById(c.parentAsset);
    if (!holder || holder.status !== "Available") {
      throw httpError(409, "This component is installed on a device that is not Available.");
    }
    from = holder._id;
  }
  const device = await getDevice(deviceId);
  if (from && String(from) === String(device._id)) throw httpError(400, "The component is already on that device.");
  const ref = await openTicketFor(ticketId, device._id);

  c.parentAsset = device._id;
  c.status = "Active";
  await c.save();
  await addLog(req, {
    component: c._id,
    action: from ? "Transferred" : "Installed",
    fromAsset: from,
    toAsset: device._id,
    ...ref,
    note: note || (from ? "Taken from an Available device" : "Installed from the available inventory"),
  });
  if (from) await refreshSpecs(from);
  await refreshSpecs(device._id);
  res.json(c);
});

// POST /components/transfer  { componentId, toDeviceId, ticketId?, note? }
export const transfer = asyncHandler(async (req, res) => {
  const { componentId, toDeviceId, ticketId, note } = req.body;
  const c = await getComponent(componentId);
  if (!c.parentAsset || c.status === "Damaged") throw httpError(409, "Only an installed component can be transferred.");
  const to = await getDevice(toDeviceId);
  if (String(c.parentAsset) === String(to._id)) throw httpError(400, "The component is already installed on that device.");
  const ref = ticketId ? await openTicketFor(ticketId, c.parentAsset) : {};

  const from = c.parentAsset;
  c.parentAsset = to._id; // pareho gihapon nga record ug ID. Ang relasyon ra ang mausab.
  c.status = ["Active", "Available"].includes(to.status) ? to.status : "Active";
  await c.save();
  await addLog(req, { component: c._id, action: "Transferred", fromAsset: from, toAsset: to._id, ...ref, note });
  await refreshSpecs(from);
  await refreshSpecs(to._id);
  res.json(c);
});

// POST /components/return-to-stock  { componentId, ticketId?, note? }
export const returnToStock = asyncHandler(async (req, res) => {
  const { componentId, ticketId, note } = req.body;
  const c = await getComponent(componentId);
  if (!c.parentAsset) throw httpError(409, "This component is not installed on a device.");
  const ref = ticketId ? await openTicketFor(ticketId, c.parentAsset) : {};

  const from = c.parentAsset;
  c.parentAsset = null;
  if (c.status !== "Damaged") c.status = "Available";
  await c.save();
  await addLog(req, { component: c._id, action: "Removed", fromAsset: from, ...ref, note: note || "Returned to the available inventory" });
  await refreshSpecs(from);
  res.json(c);
});

// GET /components/:id/history
export const history = asyncHandler(async (req, res) => {
  res.json(await ComponentLog.find({ component: req.params.id }).populate(LOG_POP).sort("-date").lean());
});

// GET /components/device/:id/logs → tanang kasaysayan sa components sa usa ka device
export const deviceLogs = asyncHandler(async (req, res) => {
  res.json(
    await ComponentLog.find({ $or: [{ fromAsset: req.params.id }, { toAsset: req.params.id }] })
      .populate(LOG_POP)
      .sort("-date")
      .lean()
  );
});