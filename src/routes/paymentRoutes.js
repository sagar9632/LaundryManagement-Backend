
import express from "express";

import {
    addPayment,
    getPaymentHistory
} from "../controllers/paymentController.js";

const router = express.Router();

router.post("/:orderId", addPayment);
router.get("/:orderId", getPaymentHistory);

export default router;
