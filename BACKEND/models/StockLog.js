import mongoose from "mongoose";
import { STOCK_MOVEMENTS } from "../constants/index.js";

const stockLogSchema = new mongoose.Schema(
  {
    asset: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
    movement: { type: String, enum: STOCK_MOVEMENTS, required: true },
    qty: { type: Number, required: true, min: 1 },
    balanceAfter: Number,
    requestedBy: String,
    purpose: String,        // Consumable Requests
    supplier: String,       // Consumable Item
    totalAmount: { type: Number, min: 0 },
    invoiceNo: String,
    requisitionNo: String,
    refNo: String,          // gigamit sa sistema (pananglit MR no.)
    remarks: String,
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("StockLog", stockLogSchema);