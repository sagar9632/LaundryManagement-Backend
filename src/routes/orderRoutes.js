
import express from "express";

import {
    createOrder,
    getOrders,
    getOrderById,
     updateOrderStatus,
    getOrderStatusHistory
} from "../controllers/orderController.js";

import { authenticateToken } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
const router = express.Router();

router.use(authenticateToken);

// View orders and invoice details
router.get("/", authorizeRoles(
    "ADMIN", "MANAGER", "STAFF", "CASHIER"
), getOrders);

router.get("/:id", authorizeRoles(
    "ADMIN", "MANAGER", "STAFF", "CASHIER"
), getOrderById);

// Create orders
router.post("/", authorizeRoles(
    "ADMIN", "MANAGER"
), createOrder);

// Update order status
router.patch("/:id/status", authorizeRoles(
    "ADMIN", "MANAGER", "STAFF"
), updateOrderStatus);

// View status history
router.get("/:id/status-history", authorizeRoles(
    "ADMIN", "MANAGER", "STAFF"
), getOrderStatusHistory);

// All order APIs require login
router.use(authenticateToken);

router.get("/", getOrders);
router.post("/", createOrder);
// Status management
router.patch("/:id/status", updateOrderStatus);
router.get("/:id/status-history", getOrderStatusHistory);
router.get("/:id", getOrderById);

export default router;
    