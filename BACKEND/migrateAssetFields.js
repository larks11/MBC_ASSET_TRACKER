import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import Asset from "./models/Asset.js";

await connectDB();

const company = await Asset.updateMany(
  { $or: [{ company: { $exists: false } }, { company: null }, { company: "" }, { company: "MAC Builders Corp." }] },
  { $set: { company: "MAC" } }
);
const addOn = await Asset.updateMany({ isAddOn: { $exists: false } }, { $set: { isAddOn: false } });

console.log(`Company updated: ${company.modifiedCount} | isAddOn set: ${addOn.modifiedCount}`);
await mongoose.connection.close();
process.exit(0);