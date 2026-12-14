import { Router } from "express";
import * as c from "../controllers/transactionController.js";
import { adminOnly } from "../middleware/auth.js";

const r = Router();
r.route("/").get(c.list).post(c.create);
r.route("/:id").get(c.get).put(c.update).delete(c.remove);
r.post("/:id/complete", adminOnly, c.complete);
r.post("/:id/reject", adminOnly, c.reject);

export default r;