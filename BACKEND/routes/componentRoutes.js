import { Router } from "express";
import * as c from "../controllers/componentController.js";

const r = Router();

r.route("/").get(c.list).post(c.create);
r.get("/available", c.available);
r.get("/device/:id/logs", c.deviceLogs);
r.get("/device/:id", c.installed);
r.get("/:id/history", c.history);
r.post("/damage", c.markDamaged);
r.post("/install", c.install);
r.post("/transfer", c.transfer);
r.post("/return-to-stock", c.returnToStock);
r.route("/:id").put(c.update).delete(c.remove);

export default r;