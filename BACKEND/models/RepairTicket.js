import mongoose from "mongoose";
import { REPAIR_STATUS } from "../constants/index.js";
import { generateDocNo } from "../utils/generateId.js";

const { Schema } = mongoose;

// 06F3 Repair monitoring + 06F2 History Record rows
const repairTicketSchema = new Schema(
  {
    ticketNo: { type: String, unique: true },
    isNote: { type: Boolean, default: false },           // History Record "Entry" (dili repair)
    dateReceived: { type: Date, default: Date.now },     // petsa nga nadawat ang asset
    asset: { type: Schema.Types.ObjectId, ref: "Asset", required: true },
    assetCode: String,
    assetType: String,
    reportedBy: { type: Schema.Types.ObjectId, ref: "Employee" }, // awtomatiko: user sa asset
    userName: String,
    problem: { type: String, required: [true, "Problem is required"] },
    diagnosis: String,
    solution: String,
    recommendation: String,
    technician: String,                                  // = repairedBy (para sa daan nga exports)
    repairedBy: String,
    repairedById: { type: Schema.Types.ObjectId, ref: "User" },
    dateStarted: Date,
    dateFinished: Date,                                  // Repaired date
    submittedAt: Date,
    approvedBy: String,
    approvedAt: Date,
    returnReason: String,
    status: { type: String, enum: REPAIR_STATUS, default: "For Repair" },
    outcome: { type: String, enum: ["Active", "Damaged"] }, // resulta human sa repair (Remarks)
    checkedBy: String,
    remarks: String,
  },
  { timestamps: true }
);

repairTicketSchema.index({ asset: 1, dateReceived: -1 });
repairTicketSchema.index({ status: 1 });

repairTicketSchema.pre("validate", async function () {
  if (this.isNew && !this.ticketNo) this.ticketNo = await generateDocNo(this.isNote ? "NTE" : "TKT");
});

export default mongoose.model("RepairTicket", repairTicketSchema);