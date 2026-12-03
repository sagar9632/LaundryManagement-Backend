
import express from "express";

import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer
} from "../controllers/customerController.js";

const router = express.Router();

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
