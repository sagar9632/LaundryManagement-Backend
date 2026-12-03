
import pool from "../config/database.js";

// Generate unique customer code
const generateCustomerCode = async (connection) => {
  const [rows] = await connection.execute(
    `SELECT customer_code
     FROM customers
     WHERE customer_code LIKE 'CUS-%'
     ORDER BY id DESC
     LIMIT 1`
  );

  let nextNumber = 1;

  if (rows.length > 0) {
    const lastCode = rows[0].customer_code;
    const lastNumber = Number(lastCode.replace("CUS-", ""));

    if (Number.isInteger(lastNumber) && lastNumber > 0) {
      nextNumber = lastNumber + 1;
    }
  }

  return `CUS-${String(nextNumber).padStart(5, "0")}`;
};

// GET: All active customers
export const getCustomers = async (req, res, next) => {
  try {
    const [customers] = await pool.execute(
      `SELECT id, customer_code, name, mobile, email,
              address, notes, is_active, created_at, updated_at
       FROM customers
       WHERE is_active = 1
       ORDER BY id DESC`
    );

    return res.status(200).json({
      success: true,
      count: customers.length,
      data: customers
    });
  } catch (error) {
    next(error);
  }
};

// GET: Customer by ID
export const getCustomerById = async (req, res, next) => {
  try {
    const customerId = Number(req.params.id);

    if (!Number.isInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const [customers] = await pool.execute(
      `SELECT *
       FROM customers
       WHERE id = ? AND is_active = 1
       LIMIT 1`,
      [customerId]
    );

    if (customers.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    return res.status(200).json({
      success: true,
      data: customers[0]
    });
  } catch (error) {
    next(error);
  }
};

// POST: Create customer
export const createCustomer = async (req, res, next) => {
  try {
    const {
      name,
      mobile,
      email = null,
      address = null,
      notes = null
    } = req.body || {};

    // Required field validation
    if (!name?.trim() || !mobile?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Customer name and mobile number are required."
      });
    }

    const customerName = name.trim();
    const customerMobile = mobile.trim();

    if (customerName.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Customer name cannot exceed 150 characters."
      });
    }

    if (customerMobile.length > 20) {
      return res.status(400).json({
        success: false,
        message: "Mobile number cannot exceed 20 characters."
      });
    }

    if (email && String(email).trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: "Email cannot exceed 150 characters."
      });
    }

    // Check duplicate mobile
    const [existing] = await pool.execute(
      `SELECT id
       FROM customers
       WHERE mobile = ? AND is_active = 1
       LIMIT 1`,
      [customerMobile]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "A customer with this mobile number already exists."
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const customerCode = await generateCustomerCode(connection);

      const [result] = await connection.execute(
        `INSERT INTO customers
          (customer_code, name, mobile, email, address, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          customerCode,
          customerName,
          customerMobile,
          email ? String(email).trim() : null,
          address?.trim() || null,
          notes?.trim() || null
        ]
      );

      await connection.commit();

      return res.status(201).json({
        success: true,
        message: "Customer created successfully.",
        data: {
          id: result.insertId,
          customer_code: customerCode,
          name: customerName,
          mobile: customerMobile,
          email: email ? String(email).trim() : null,
          address: address?.trim() || null,
          notes: notes?.trim() || null
        }
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "Customer code or mobile number already exists."
      });
    }

    next(error);
  }
};

// PUT: Update customer
export const updateCustomer = async (req, res, next) => {
  try {
    const customerId = Number(req.params.id);

    if (!Number.isInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const {
      name,
      mobile,
      email = null,
      address = null,
      notes = null
    } = req.body || {};

    if (!name?.trim() || !mobile?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Customer name and mobile number are required."
      });
    }

    const customerName = name.trim();
    const customerMobile = mobile.trim();

    if (customerName.length > 150 || customerMobile.length > 20) {
      return res.status(400).json({
        success: false,
        message: "Customer name or mobile number exceeds the allowed length."
      });
    }

    if (email && String(email).trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: "Email cannot exceed 150 characters."
      });
    }

    const [customer] = await pool.execute(
      `SELECT id
       FROM customers
       WHERE id = ? AND is_active = 1`,
      [customerId]
    );

    if (customer.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    const [duplicate] = await pool.execute(
      `SELECT id
       FROM customers
       WHERE mobile = ?
         AND id != ?
         AND is_active = 1
       LIMIT 1`,
      [customerMobile, customerId]
    );

    if (duplicate.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This mobile number is already used by another customer."
      });
    }

    await pool.execute(
      `UPDATE customers
       SET name = ?,
           mobile = ?,
           email = ?,
           address = ?,
           notes = ?
       WHERE id = ? AND is_active = 1`,
      [
        customerName,
        customerMobile,
        email ? String(email).trim() : null,
        address?.trim() || null,
        notes?.trim() || null,
        customerId
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Customer updated successfully."
    });
  } catch (error) {
    next(error);
  }
};

// DELETE: Soft delete customer
export const deleteCustomer = async (req, res, next) => {
  try {
    const customerId = Number(req.params.id);

    if (!Number.isInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const [result] = await pool.execute(
      `UPDATE customers
       SET is_active = 0
       WHERE id = ? AND is_active = 1`,
      [customerId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Customer deleted successfully."
    });
  } catch (error) {
    next(error);
  }
};
