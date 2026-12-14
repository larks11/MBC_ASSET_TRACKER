import mongoose from "mongoose";
import { generateAssetId } from "../utils/generateId.js";

const { Schema } = mongoose;
export const ADDON_STATUS = ["Active", "Available", "Damaged"];

// Component / add-on: lahi nga record gikan sa main Asset. Ang Asset ID niini nagpabilin bisag ma-transfer.
const addOnSchema = new Schema(
  {
    addOnId: { type: String, unique: true, immutable: true }, // auto: ICT-RM-00001
    assetType: { type: String, required: [true, "Add-on name is required"], trim: true },
    capacity: { type: String, trim: true }, // RAM / Storage size
    company: { type: String, trim: true, default: "MAC" },
    brand: { type: String, trim: true },
    model: { type: String, trim: true },
    serialNo: { type: String, trim: true },
    description: { type: String, trim: true },
    status: { type: String, enum: ADDON_STATUS, default: "Available" },
    parentAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null }, // asa karon naka-install
    originAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null }, // asa gikan sa sinugdanan
    amount: { type: Number, min: 0 },
    rfNo: String,
    poNo: String,
    supplier: String,
    invoiceNo: String,
    invoiceDate: Date,
    rrNo: String,
    receivedDate: Date,
    warrantyDate: Date,
    remarks: String,
  },
  { timestamps: true }
);

addOnSchema.index({ parentAsset: 1, status: 1 });
addOnSchema.index({ status: 1, assetType: 1 });
addOnSchema.index({ serialNo: 1 });

addOnSchema.pre("validate", async function () {
  if (this.isNew && !this.addOnId && this.assetType) {
    this.addOnId = await generateAssetId(this.assetType);
  }
});

export default mongoose.model("AddOn", addOnSchema);