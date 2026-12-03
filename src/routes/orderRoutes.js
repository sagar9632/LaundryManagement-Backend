
import express from "express";

import {
    createOrder,
    getOrders,
    getOrderById,
     updateOrderStatus,
    getOrderStatusHistory
} from "../controllers/orderController.js";

import { authenticateToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// All order APIs require login
router.use(authenticateToken);

router.get("/", getOrders);
router.post("/", createOrder);
// Status management
router.patch("/:id/status", updateOrderStatus);
router.get("/:id/status-history", getOrderStatusHistory);
router.get("/:id", getOrderById);

export default router;
    