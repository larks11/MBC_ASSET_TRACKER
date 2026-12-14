import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import Asset from "./models/Asset.js";
import AddOn from "./models/AddOn.js";

await connectDB();

const STATUS = { Active: "Active", Available: "Available", Damaged: "Damaged", "For Repair": "Active", Disposed: "Damaged" };
const old = await Asset.find({ isAddOn: true }).lean();

let moved = 0;
let already = 0;
for (const a of old) {
  if (await AddOn.exists({ _id: a._id })) {
    already += 1;
  } else {
    await AddOn.create({
      _id: a._id,
      addOnId: a.assetId,
      assetType: a.assetType,
      company: a.company,
      brand: a.brand,
      model: a.model,
      serialNo: a.serialNo,
      description: a.description,
      amount: a.amount,
      rfNo: a.rfNo,
      poNo: a.poNo,
      supplier: a.supplier,
      invoiceNo: a.invoiceNo,
      invoiceDate: a.invoiceDate,
      rrNo: a.rrNo,
      receivedDate: a.receivedDate,
      warrantyDate: a.warrantyDate,
      remarks: a.remarks,
      status: STATUS[a.status] || "Available",
      parentAsset: a.parentAsset || null,
      originAsset: a.originAsset || a.parentAsset || null,
      createdAt: a.createdAt,
    });
    moved += 1;
  }
  await Asset.collection.deleteOne({ _id: a._id }); // tangtangon sa assets
}

console.log(`Add-ons moved: ${moved} | already moved: ${already} | total found: ${old.length}`);
await mongoose.connection.close();
process.exit(0);