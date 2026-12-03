
import express from "express";

import {
    addPayment,
    getPaymentHistory
} from "../controllers/paymentController.js";

import { authenticateToken } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
const router = express.Router();

// All payment routes require authentication
router.use(authenticateToken);

// Collect payment
router.post("/:orderId", authorizeRoles(
    "ADMIN", "MANAGER", "CASHIER"
), addPayment);

// View payment history
router.get("/:orderId", authorizeRoles(
    "ADMIN", "MANAGER", "CASHIER"
), getPaymentHistory);

export default router;
