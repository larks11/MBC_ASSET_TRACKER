import mongoose from "mongoose";
import { COMPONENT_ACTIONS } from "../constants/index.js";

const { Schema } = mongoose;

// Kasaysayan sa matag component: asa gikan, asa na-install, kinsa ug kanus-a
const componentLogSchema = new Schema(
  {
    component: { type: Schema.Types.ObjectId, ref: "AddOn", required: true, index: true },
    action: { type: String, enum: COMPONENT_ACTIONS, required: true },
    fromAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null },
    toAsset: { type: Schema.Types.ObjectId, ref: "Asset", default: null },
    ticket: { type: Schema.Types.ObjectId, ref: "RepairTicket", default: null },
    ticketNo: String,
    by: String,
    note: String,
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

componentLogSchema.index({ fromAsset: 1, date: -1 });
componentLogSchema.index({ toAsset: 1, date: -1 });

export default mongoose.model("ComponentLog", componentLogSchema);