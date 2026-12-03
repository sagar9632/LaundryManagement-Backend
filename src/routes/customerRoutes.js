
import express from "express";

import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer
} from "../controllers/customerController.js";

const router = express.Router();
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
router.use(authenticateToken);

router.use(authorizeRoles("ADMIN", "MANAGER"));
// Get all active customers
router.get("/", getCustomers);

// Get customer by ID
router.get("/:id", getCustomerById);

// Create new customer
router.post("/", createCustomer);

// Update customer
router.put("/:id", updateCustomer);

// Soft delete customer
router.delete("/:id", deleteCustomer);

export default router;
