
import express from "express";

import {
    getDashboardSummary,
    getDashboardRevenue,
    getDashboardOrderStatus,
    getDashboardRecent,
    getDashboardReports
} from "../controllers/dashboardController.js";

import { authenticateToken } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
const router = express.Router();

router.use(authenticateToken);
router.use(authorizeRoles(
    "ADMIN", "MANAGER", "STAFF", "CASHIER"
));
router.get("/summary", getDashboardSummary);
router.get("/revenue", getDashboardRevenue);
router.get("/order-status", getDashboardOrderStatus);
router.get("/recent", getDashboardRecent);
router.get(
    "/reports",
    authorizeRoles("ADMIN", "MANAGER"),
    getDashboardReports
);

export default router;
