import express from "express";

import {
  getCategories,
  getServices,
  createService,
  getServiceRates,
  addServiceRate,
  deleteService,
  deleteServiceRate
} from "../controllers/serviceController.js";
const router = express.Router();
router.use(authenticateToken);
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
router.use(authorizeRoles("ADMIN", "MANAGER"));
// Categories
router.get("/categories", getCategories);

// Services
router.get("/", getServices);
router.post("/", createService);

// Service rate history and new rates
router.get("/:id/rates", getServiceRates);
router.post("/:id/rates", addServiceRate);
router.delete("/:id", deleteService);
router.delete("/:id/rates/:rateId", deleteServiceRate);
export default router;