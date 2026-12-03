import pool from "../config/database.js";

// GET /api/services/categories
export const getCategories = async (req, res) => {
  try {
    const [categories] = await pool.query(
      `SELECT id, category_name, description
       FROM service_categories
       WHERE is_active = 1
       ORDER BY category_name ASC`
    );

    return res.status(200).json({
      success: true,
      count: categories.length,
      data: categories
    });
  } catch (error) {
    console.error("Get Categories Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch service categories."
    });
  }
};


// GET /api/services
export const getServices = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
          s.id,
          s.category_id,
          sc.category_name,
          s.service_name,
          s.description,
          s.is_active,
          sr.id AS rate_id,
          sr.billing_type,
          sr.rate,
          sr.effective_from
       FROM services s
       INNER JOIN service_categories sc
          ON sc.id = s.category_id
       LEFT JOIN service_rates sr
          ON sr.service_id = s.id
          AND sr.is_active = 1
          AND sr.effective_from = (
              SELECT MAX(sr2.effective_from)
              FROM service_rates sr2
              WHERE sr2.service_id = s.id
                AND sr2.billing_type = sr.billing_type
                AND sr2.is_active = 1
                AND sr2.effective_from <= CURDATE()
          )
       WHERE s.is_active = 1
         AND sc.is_active = 1
       ORDER BY s.id DESC`
    );

    // Combine multiple billing types under one service.
    const serviceMap = new Map();

    for (const row of rows) {
      if (!serviceMap.has(String(row.id))) {
        serviceMap.set(String(row.id), {
          id: row.id,
          category_id: row.category_id,
          category_name: row.category_name,
          service_name: row.service_name,
          description: row.description,
          rates: []
        });
      }

      if (row.rate_id !== null) {
        serviceMap.get(String(row.id)).rates.push({
          id: row.rate_id,
          billing_type: row.billing_type,
          rate: row.rate,
          effective_from: row.effective_from
        });
      }
    }

    const services = Array.from(serviceMap.values());

    return res.status(200).json({
      success: true,
      count: services.length,
      data: services
    });
  } catch (error) {
    console.error("Get Services Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch services."
    });
  }
};


// POST /api/services
export const createService = async (req, res) => {
  try {
    const {
      category_id,
      service_name,
      description
    } = req.body;

    if (
      !category_id ||
      !/^\d+$/.test(String(category_id)) ||
      !service_name ||
      typeof service_name !== "string" ||
      !service_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Category and service name are required."
      });
    }

    const name = service_name.trim();

    if (name.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Service name cannot exceed 150 characters."
      });
    }

    const [categories] = await pool.query(
      `SELECT id
       FROM service_categories
       WHERE id = ? AND is_active = 1`,
      [String(category_id)]
    );

    if (categories.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active service category not found."
      });
    }

    const [result] = await pool.query(
      `INSERT INTO services
        (category_id, service_name, description)
       VALUES (?, ?, ?)`,
      [
        String(category_id),
        name,
        description?.trim() || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Service created successfully.",
      data: {
        id: result.insertId,
        category_id: String(category_id),
        service_name: name,
        description: description?.trim() || null
      }
    });
  } catch (error) {
    console.error("Create Service Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create service."
    });
  }
};


// GET /api/services/:id/rates
export const getServiceRates = async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID."
      });
    }

    const [services] = await pool.query(
      "SELECT id FROM services WHERE id = ?",
      [id]
    );

    if (services.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Service not found."
      });
    }

    const [rates] = await pool.query(
      `SELECT
          id,
          service_id,
          billing_type,
          rate,
          effective_from,
          is_active
       FROM service_rates
       WHERE service_id = ?
       ORDER BY effective_from DESC, id DESC`,
      [id]
    );

    return res.status(200).json({
      success: true,
      count: rates.length,
      data: rates
    });
  } catch (error) {
    console.error("Get Service Rates Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch rate history."
    });
  }
};


// POST /api/services/:id/rates
export const addServiceRate = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      billing_type,
      rate,
      effective_from
    } = req.body;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID."
      });
    }

    if (!["ITEM", "KG"].includes(billing_type)) {
      return res.status(400).json({
        success: false,
        message: "Billing type must be ITEM or KG."
      });
    }

    // DECIMAL(12,2): up to 10 digits before decimal.
    const rateString = String(rate ?? "");

    if (!/^\d{1,10}(\.\d{1,2})?$/.test(rateString) ||
        Number(rateString) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid rate greater than zero (maximum 2 decimal places)."
      });
    }

    // Validate YYYY-MM-DD format and actual calendar date.
    if (
      typeof effective_from !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(effective_from)
    ) {
      return res.status(400).json({
        success: false,
        message: "Effective date must be in YYYY-MM-DD format."
      });
    }

    const date = new Date(`${effective_from}T00:00:00.000Z`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== effective_from
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid effective date."
      });
    }

    const [services] = await pool.query(
      `SELECT id
       FROM services
       WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (services.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active service not found."
      });
    }

    // Prevent two rates for the same billing type and effective date.
    const [existingRates] = await pool.query(
      `SELECT id
       FROM service_rates
       WHERE service_id = ?
         AND billing_type = ?
         AND effective_from = ?
       LIMIT 1`,
      [id, billing_type, effective_from]
    );

    if (existingRates.length > 0) {
      return res.status(409).json({
        success: false,
        message: "A rate already exists for this billing type and effective date."
      });
    }

    // Keep previous rate records for history.
    const [result] = await pool.query(
      `INSERT INTO service_rates
        (service_id, billing_type, rate, effective_from)
       VALUES (?, ?, ?, ?)`,
      [id, billing_type, rateString, effective_from]
    );

    return res.status(201).json({
      success: true,
      message: "Service rate added successfully.",
      data: {
        id: result.insertId,
        service_id: id,
        billing_type,
        rate: rateString,
        effective_from
      }
    });
  } catch (error) {
    console.error("Add Service Rate Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add service rate."
    });
  }
};

// DELETE /api/services/:id
// Soft delete: service ko inactive karna
export const deleteService = async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID."
      });
    }

    const [result] = await pool.query(
      `UPDATE services
       SET is_active = 0
       WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Active service not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service deleted successfully."
    });

  } catch (error) {
    console.error("Delete Service Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete service."
    });
  }
};
// DELETE /api/services/:id/rates/:rateId
export const deleteServiceRate = async (req, res) => {
  try {
    const { id, rateId } = req.params;

    if (!/^\d+$/.test(id) || !/^\d+$/.test(rateId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service or rate ID."
      });
    }

    const [result] = await pool.query(
      `UPDATE service_rates
       SET is_active = 0
       WHERE id = ?
         AND service_id = ?
         AND is_active = 1`,
      [rateId, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Active service rate not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service rate deactivated successfully."
    });

  } catch (error) {
    console.error("Delete Service Rate Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete service rate."
    });
  }
};