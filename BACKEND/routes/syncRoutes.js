import express, { Router } from "express";
import asyncHandler from "../utils/asyncHandler.js";
import httpError from "../utils/httpError.js";
import { protect, superAdminOnly } from "../sync/guards.js";
import { runSync, restoreFromCloud, getStatus } from "../sync/engine.js";
import { buildBackup, importBackup, uploadBackupToCloud, listCloudBackups, openCloudBackup } from "../sync/backup.js";
import { SyncError, SYNC_ERROR_STATUS } from "../sync/cloud.js";

const router = Router();

// I-convert ang SyncError ngadto sa husto nga HTTP status
const wrap = (fn) =>
  asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof SyncError) throw httpError(SYNC_ERROR_STATUS[e.code] || 500, e.message);
      throw e;
    }
  });

const today = () => new Date().toISOString().slice(0, 10);

// Status: bisan kinsa nga naka-login (para sa indicator sa sidebar)
router.get("/status", protect, wrap(async (req, res) => res.json(await getStatus({ check: req.query.check === "1" }))));

// Ang uban admin lang
router.post(
  "/run",
  protect,
  superAdminOnly,
  wrap(async (req, res) => {
    const direction = ["both", "push", "pull"].includes(req.body?.direction) ? req.body.direction : "both";
    res.json(await runSync({ direction, trigger: "manual" }));
  })
);

router.post(
  "/restore",
  protect,
  superAdminOnly,
  wrap(async (req, res) => {
    if (req.body?.confirm !== true) throw httpError(400, "Kinahanglan i-confirm (confirm: true). Malimpyohan ang local data.");
    res.json(await restoreFromCloud());
  })
);

// ---- Backup ----
router.get(
  "/backup/export",
  protect,
  superAdminOnly,
  wrap(async (req, res) => {
    const buf = await buildBackup();
    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="IAMS-backup-${today()}.zip"`,
    });
    res.send(buf);
  })
);

router.post(
  "/backup/import",
  protect,
  superAdminOnly,
  express.raw({ type: "*/*", limit: process.env.BACKUP_UPLOAD_LIMIT || "500mb" }),
  wrap(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, "Walay na-upload nga backup file.");
    res.json(await importBackup(req.body, req.query.mode === "replace" ? "replace" : "merge"));
  })
);

router.post("/backup/cloud", protect, superAdminOnly, wrap(async (req, res) => res.json(await uploadBackupToCloud())));
router.get("/backup/cloud", protect, superAdminOnly, wrap(async (req, res) => res.json(await listCloudBackups())));
router.get(
  "/backup/cloud/:id",
  protect,
  superAdminOnly,
  wrap(async (req, res) => {
    const { meta, stream } = await openCloudBackup(req.params.id);
    res.set({ "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${meta.filename}"` });
    stream.on("error", () => res.end());
    stream.pipe(res);
  })
);

export default router;
