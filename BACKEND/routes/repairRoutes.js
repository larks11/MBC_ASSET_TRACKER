import { Router } from "express";
import * as c from "../controllers/repairController.js";
import { adminOnly } from "../middleware/auth.js";

// Ang protect gi-apply na sa routes/index.js
const r = Router();

r.route("/").get(c.list).post(c.create);
r.get("/:id/components", c.components);
r.post("/:id/submit", c.submitForRelease);
r.post("/:id/approve", adminOnly, c.approve);
r.post("/:id/return", adminOnly, c.returnToTechnician);
r.route("/:id").get(c.get).put(c.update).delete(c.remove);

export default r;