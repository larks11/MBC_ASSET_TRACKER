import User from "../models/User.js";

const DEFAULT_ADMIN = {
  username: "admin",
  name: "RESMAR CORDERO",
  email: "admin@macbuilders.local",
};

// Gi-run sa matag start sa server. Safe ni i-run balik-balik: dili maghimo og duplicate.
export default async function seedAdmin() {
  // Mga account nga gihimo sa dili pa ang approval system = Approved na (aron dili ma-lock out)
  const migrated = await User.updateMany(
    { status: { $exists: false } },
    { $set: { status: "approved" } }
  );
  if (migrated.modifiedCount)
    console.log(`Marked ${migrated.modifiedCount} existing account(s) as approved`);

  const exists = await User.findOne({
    $or: [{ username: DEFAULT_ADMIN.username }, { email: DEFAULT_ADMIN.email }],
  });

  if (exists) {
    // Siguroha nga naay usa ka Super Admin. Kung wala pa, i-promote ang default admin.
    const hasSuper = await User.exists({ role: "admin", isSuperAdmin: true, status: "approved" });
    if (!hasSuper) {
      exists.role = "admin";
      exists.status = "approved";
      exists.isSuperAdmin = true;
      // Ilisi ra ang daang default nga ngalan; dili i-overwrite kung giusab na nimo
      if (exists.name === "System Administrator") exists.name = DEFAULT_ADMIN.name;
      await exists.save();
      console.log(`Super Admin set: ${exists.name} (username: ${exists.username})`);
    }
    return; // Dili i-overwrite ang password
  }

  await User.create({
    ...DEFAULT_ADMIN,
    password: process.env.DEFAULT_ADMIN_PASSWORD || "adminMBC1234", // ma-hash sa bcrypt sa User model
    role: "admin",
    isSuperAdmin: true,
    status: "approved",
  });
  console.log("Default Super Admin account created (username: admin)");
}
