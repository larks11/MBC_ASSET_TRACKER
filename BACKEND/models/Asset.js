
import mongoose from "mongoose";
import { ASSET_STATUS, ASSET_CATEGORIES } from "../constants/index.js";
import { generateAssetId } from "../utils/generateId.js";
import AddOn from "./AddOn.js";
import ComponentLog from "./ComponentLog.js";

const { Schema } = mongoose;

// 06F2 Asset History Record: details for desktops & laptops
const specsSchema = new Schema(
  {
    operatingSystem: String,
    systemType: String,
    processor: String,
    ram: String,
    hardDisk: String,
    motherboard: String,
    opticalDiskDrive: String,
    cardReader: String,
    programsInstalled: String,
  },
  { _id: false }
);

const assetSchema = new Schema(
  {
    assetId: { type: String, unique: true, immutable: true }, // auto: ICT-XX-00001
    company: { type: String, trim: true, default: "MAC" },
    category: { type: String, enum: ASSET_CATEGORIES, default: "Non-Consumable" },
    assetType: { type: String, required: [true, "Asset type is required"], trim: true },
    brand: { type: String, trim: true },
    model: { type: String, trim: true },
    serialNo: { type: String, trim: true },
    description: { type: String, trim: true },
    status: { type: String, enum: ASSET_STATUS, default: "Available" },
    currentUser: { type: Schema.Types.ObjectId, ref: "Employee", default: null },
    location: { type: String, trim: true },

    // Add-on (RAM, Motherboard, ...) nga konektado sa usa ka Desktop/Laptop
    isAddOn: { type: Boolean, default: false, index: true },
    parentAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null },
    originAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null },

    // Consumables
    quantity: { type: Number, default: 1, min: 0 },
    unit: { type: String, trim: true },
    reorderLevel: { type: Number, default: 0, min: 0 },

    // 01F1 / 01F2: request & receiving info
    rfNo: String,
    acumaticaRI: String,
    poNo: String,
    datePurchased: Date,
    supplier: String,
    invoiceDate: Date,
    invoiceNo: String,
    warrantyDate: Date,
    rrNo: String,
    amount: { type: Number, min: 0 },
    receivedDate: Date,

    specs: { type: specsSchema, default: () => ({}) },
    remarks: String,
  },
  { timestamps: true }
);

assetSchema.index({ category: 1, status: 1 });
assetSchema.index({ assetType: 1 });
assetSchema.index({ currentUser: 1 });
assetSchema.index({ serialNo: 1 });
assetSchema.index({ parentAsset: 1 });

assetSchema.pre("validate", async function () {
  if (this.isNew && !this.assetId && this.assetType) {
    this.assetId = await generateAssetId(this.assetType);
  }
});

// Ang status sa mga component mosunod sa status sa device (gawas sa individual nga Damaged)
async function syncComponents(device) {
  if (device.status === "Active" || device.status === "Available") {
    await AddOn.updateMany(
      {
        parentAsset: device._id,
        status: { $in: ["Active", "Available"] },
      },
      { $set: { status: device.status } }
    );
  } else if (device.status === "Damaged") {
    // Ang device na-Damage: ang gamiton pa nga components mahimong Available ug ma-detach
    const parts = await AddOn.find({
      parentAsset: device._id,
      status: { $ne: "Damaged" },
    });

    for (const p of parts) {
      p.status = "Available";
      p.parentAsset = null;
      await p.save();

      await ComponentLog.create({
        component: p._id,
        action: "Removed",
        fromAsset: device._id,
        by: "System",
        note: "The device was marked Damaged. Component returned to the available inventory.",
      });
    }
  }
}

assetSchema.pre("save", function () {
  this.$locals.statusChanged = !this.isNew && this.isModified("status");
});

assetSchema.post("save", async function (doc) {
  if (!doc.$locals.statusChanged) return;

  doc.$locals.statusChanged = false;
  await syncComponents(doc);
});

export default mongoose.model("Asset", assetSchema);
