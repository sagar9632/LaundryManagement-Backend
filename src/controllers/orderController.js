
import pool from "../config/database.js";
import { calculateBilling } from "../services/billingService.js";
import { z } from "zod";
import { randomUUID } from "crypto";
import Decimal from "decimal.js";

const itemSchema = z.discriminatedUnion("billing_type", [
    z.object({
        service_id: z.number().int().positive(),
        billing_type: z.literal("ITEM"),
        item_name: z.string().trim().min(1).max(150).optional(),
        quantity: z.number().positive().max(100000),
        item_notes: z.string().max(255).optional()
    }),
    z.object({
        service_id: z.number().int().positive(),
        billing_type: z.literal("KG"),
        item_name: z.string().trim().min(1).max(150).optional(),
        weight_kg: z.number().positive().max(100000),
        item_notes: z.string().max(255).optional()
    })
]);

const orderSchema = z.object({
    customer_id: z.number().int().positive(),
    
    expected_delivery: z.string().optional().nullable(),
    notes: z.string().max(2000).optional(),

    items: z.array(itemSchema).min(1).max(200),

    discount: z.object({
        type: z.enum(["NONE", "PERCENT", "FIXED"]),
        value: z.number().min(0)
    }).default({
        type: "NONE",
        value: 0
    }),

    gst: z.object({
        enabled: z.boolean(),
        rate: z.number().min(0).max(100),
        supply_type: z.enum(["INTRA_STATE", "INTER_STATE"])
    }),

    initial_payment: z.object({
        amount: z.number().positive(),
        payment_method: z.enum([
            "CASH",
            "UPI",
            "CARD",
            "BANK_TRANSFER",
            "OTHER"
        ]),
        transaction_reference: z.string().max(150).optional()
    }).optional()
});

const statusUpdateSchema = z.object({
    status: z.enum([
        "RECEIVED",
        "PROCESSING",
        "READY",
        "DELIVERED",
        "CANCELLED"
    ]),
    remarks: z.string().trim().max(255).optional()
});
// CREATE ORDER
export const createOrder = async (req, res, next) => {
    const connection = await pool.getConnection();

    try {
        const validation = orderSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid order details",
                errors: validation.error.flatten()
            });
        }

        const data = validation.data;
        const createdBy = req.user.id;
        await connection.beginTransaction();

        // Verify customer
        const [customers] = await connection.execute(
            `SELECT id
             FROM customers
             WHERE id = ? AND is_active = 1`,
            [data.customer_id]
        );

        if (!customers.length) {
            throw Object.assign(
                new Error("Customer not found"),
                { statusCode: 404 }
            );
        }

        // Verify user
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ? AND is_active = 1`,
            [createdBy]
        );

        if (!users.length) {
            throw Object.assign(
                new Error("Invalid user"),
                { statusCode: 400 }
            );
        }

        // Fetch current rates and calculate every item
        const calculatedItems = [];

        for (const item of data.items) {
            const [services] = await connection.execute(
                `SELECT
                    s.id,
                    s.service_name,
                    r.rate
                 FROM services s
                 INNER JOIN service_rates r
                    ON r.service_id = s.id
                 WHERE s.id = ?
                   AND s.is_active = 1
                   AND r.billing_type = ?
                   AND r.is_active = 1
                   AND r.effective_from <= CURRENT_DATE()
                 ORDER BY r.effective_from DESC, r.id DESC
                 LIMIT 1`,
                [item.service_id, item.billing_type]
            );

            if (!services.length) {
                throw Object.assign(
                    new Error(
                        `No active ${item.billing_type} rate found for service ID ${item.service_id}`
                    ),
                    { statusCode: 400 }
                );
            }

            const service = services[0];

            const unitPrice = new Decimal(service.rate);

            const quantity = item.billing_type === "ITEM"
                ? new Decimal(item.quantity)
                : new Decimal(0);

            const weight = item.billing_type === "KG"
                ? new Decimal(item.weight_kg)
                : new Decimal(0);

            const billedUnits = item.billing_type === "ITEM"
                ? quantity
                : weight;

            const lineTotal = billedUnits
                .mul(unitPrice)
                .toDecimalPlaces(2);

            calculatedItems.push({
                serviceId: service.id,
                itemName: item.item_name || service.service_name,
                billingType: item.billing_type,
                quantity,
                weight,
                unitPrice,
                lineTotal,
                notes: item.item_notes || null
            });
        }

        // Calculate invoice totals on the server
        const billing = calculateBilling({
            items: calculatedItems,
            discountType: data.discount.type,
            discountValue: data.discount.value,
            taxRate: data.gst.enabled ? data.gst.rate : 0,
            supplyType: data.gst.supply_type
        });

        const grandTotal = new Decimal(billing.grandTotal);

        // Validate advance payment
        const initialPayment = data.initial_payment;

        if (
            initialPayment &&
            new Decimal(initialPayment.amount).gt(grandTotal)
        ) {
            throw Object.assign(
                new Error("Advance payment cannot exceed invoice total"),
                { statusCode: 400 }
            );
        }

        // Unique invoice number
        const invoiceNo =
            "INV-" +
            new Date().toISOString().slice(0, 10).replaceAll("-", "") +
            "-" +
            randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();

        // Save order
        const [orderResult] = await connection.execute(
            `INSERT INTO orders (
                invoice_no,
                customer_id,
                created_by,
                expected_delivery,
                subtotal,
                discount_type,
                discount_value,
                discount_amount,
                tax_rate,
                tax_amount,
                cgst_amount,
                sgst_amount,
                igst_amount,
                supply_type,
                grand_total,
                order_status,
                notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?)`,
            [
                invoiceNo,
                data.customer_id,
                createdBy,
                data.expected_delivery || null,
                billing.subtotal,
                data.discount.type,
                data.discount.value.toFixed(2),
                billing.discountAmount,
                billing.taxRate,
                billing.taxAmount,
                billing.cgstAmount,
                billing.sgstAmount,
                billing.igstAmount,
                data.gst.supply_type,
                billing.grandTotal,
                data.notes || null
            ]
        );

        const orderId = orderResult.insertId;

        // Save order items
        for (const item of calculatedItems) {
            await connection.execute(
                `INSERT INTO order_items (
                    order_id,
                    service_id,
                    item_name,
                    billing_type,
                    quantity,
                    weight_kg,
                    unit_price,
                    line_total,
                    item_notes
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    orderId,
                    item.serviceId,
                    item.itemName,
                    item.billingType,
                    item.quantity.toFixed(2),
                    item.weight.toFixed(3),
                    item.unitPrice.toFixed(2),
                    item.lineTotal.toFixed(2),
                    item.notes
                ]
            );
        }

        // Save initial payment if provided
        let paidAmount = new Decimal(0);
        let receiptNo = null;

        if (initialPayment) {
            paidAmount = new Decimal(initialPayment.amount);

            receiptNo =
                "PAY-" +
                randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();

            await connection.execute(
                `INSERT INTO payments (
                    order_id,
                    payment_receipt_no,
                    amount,
                    payment_method,
                    transaction_reference,
                    received_by
                )
                VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    orderId,
                    receiptNo,
                    paidAmount.toFixed(2),
                    initialPayment.payment_method,
                    initialPayment.transaction_reference || null,
                    createdBy
                ]
            );
        }

        // Save initial status history
        await connection.execute(
            `INSERT INTO order_status_history (
                order_id,
                old_status,
                new_status,
                changed_by,
                remarks
            )
            VALUES (?, NULL, 'RECEIVED', ?, 'Order created')`,
            [orderId, createdBy]
        );

        await connection.commit();

        const balance = grandTotal.minus(paidAmount);

        res.status(201).json({
            success: true,
            message: "Order created successfully",

            data: {
                order_id: orderId,
                invoice_no: invoiceNo,
                order_status: "RECEIVED",

                items: calculatedItems.map(item => ({
                    service_id: item.serviceId,
                    item_name: item.itemName,
                    billing_type: item.billingType,
                    quantity: item.quantity.toFixed(2),
                    weight_kg: item.weight.toFixed(3),
                    unit_price: item.unitPrice.toFixed(2),
                    line_total: item.lineTotal.toFixed(2)
                })),

                billing,
                payment: {
                    paid_amount: paidAmount.toFixed(2),
                    balance_amount: balance.toFixed(2),
                    payment_status: balance.isZero()
                        ? "PAID"
                        : paidAmount.isZero()
                            ? "UNPAID"
                            : "PARTIALLY_PAID",
                    receipt_no: receiptNo
                }
            }
        });

    } catch (error) {
        await connection.rollback();
        next(error);

    } finally {
        connection.release();
    }
};


// GET ALL ORDERS
export const getOrders = async (req, res, next) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );
        const offset = (page - 1) * limit;

        const search = String(req.query.search || "").trim();
        const status = String(req.query.status || "").trim().toUpperCase();

        const allowedStatuses = [
            "RECEIVED",
            "PROCESSING",
            "READY",
            "DELIVERED",
            "CANCELLED"
        ];

        const conditions = [];
        const params = [];

        if (search) {
            conditions.push(`(
                o.invoice_no LIKE ?
                OR c.name LIKE ?
                OR c.mobile LIKE ?
            )`);

            const searchValue = `%${search}%`;
            params.push(searchValue, searchValue, searchValue);
        }

        if (status) {
            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid order status."
                });
            }

            conditions.push("o.order_status = ?");
            params.push(status);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const [countResult] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM orders o
             INNER JOIN customers c ON c.id = o.customer_id
             ${whereClause}`,
            params
        );

        const [orders] = await pool.execute(
            `SELECT
                o.id,
                o.invoice_no,
                o.customer_id,
                c.name AS customer_name,
                c.mobile AS customer_mobile,
                o.order_date,
                o.expected_delivery,
                o.subtotal,
                o.discount_amount,
                o.tax_amount,
                o.grand_total,
                o.order_status,
                COALESCE(p.total_paid, 0) AS total_paid,
                CASE
                    WHEN o.order_status = 'CANCELLED' THEN 0
                    ELSE GREATEST(
                        o.grand_total - COALESCE(p.total_paid, 0),
                        0
                    )
                END AS balance_amount,

                o.cancellation_charge_amount,
                o.cancellation_waived_amount,
                o.cancelled_at
             FROM orders o
             INNER JOIN customers c ON c.id = o.customer_id
             LEFT JOIN (
                SELECT order_id, SUM(amount) AS total_paid
                FROM payments
                GROUP BY order_id
             ) p ON p.order_id = o.id
             ${whereClause}
             ORDER BY o.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(countResult[0].total);

        return res.status(200).json({
            success: true,
            data: orders,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        next(error);
    }
};


// GET ORDER BY ID
export const getOrderById = async (req, res, next) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        // Fetch order and customer details
        const [orders] = await pool.execute(
            `SELECT
            o.*,
            c.customer_code,
            c.name AS customer_name,
            c.mobile AS customer_mobile,
            c.email AS customer_email,
            c.address AS customer_address,
            u.name AS created_by_name
             FROM orders o
             INNER JOIN customers c ON c.id = o.customer_id
             INNER JOIN users u ON u.id = o.created_by
             WHERE o.id = ?
             LIMIT 1`,
            [orderId]
        );

        if (!orders.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const order = orders[0];

        // Fetch order items
        const [items] = await pool.execute(
            `SELECT
                oi.*,
                s.service_name,
                sc.category_name
             FROM order_items oi
             LEFT JOIN services s ON s.id = oi.service_id
             LEFT JOIN service_categories sc ON sc.id = s.category_id
             WHERE oi.order_id = ?
             ORDER BY oi.id ASC`,
            [orderId]
        );

        // Fetch payment history
        const [payments] = await pool.execute(
            `SELECT
                p.id,
                p.payment_receipt_no,
                p.amount,
                p.payment_method,
                p.transaction_reference,
                p.payment_date,
                p.notes,
                u.name AS received_by_name
             FROM payments p
             LEFT JOIN users u ON u.id = p.received_by
             WHERE p.order_id = ?
             ORDER BY p.payment_date DESC, p.id DESC`,
            [orderId]
        );

        // Calculate paid amount and balance
        const totalPaid = payments.reduce(
            (total, payment) =>
                total.plus(new Decimal(payment.amount)),
            new Decimal(0)
        );

       const grandTotal = new Decimal(order.grand_total);

        const isCancelled = order.order_status === "CANCELLED";

        // Cancelled order has no outstanding collection
        const balance = isCancelled
            ? new Decimal(0)
            : Decimal.max(grandTotal.minus(totalPaid), 0);

        let paymentStatus = "UNPAID";

        if (totalPaid.gte(grandTotal)) {
            paymentStatus = "PAID";
        } else if (totalPaid.gt(0)) {
            paymentStatus = "PARTIALLY_PAID";
        }

        return res.status(200).json({
            success: true,
            data: {
                ...order,
                items,
                payments,
                payment_summary: {
                    grand_total: grandTotal.toFixed(2),

                    total_paid: totalPaid.toFixed(2),

                    balance_amount: balance.toFixed(2),

                    payment_status: paymentStatus,

                    cancellation_charge_amount:
                        new Decimal(order.cancellation_charge_amount || 0).toFixed(2),

                    cancellation_waived_amount:
                        new Decimal(order.cancellation_waived_amount || 0).toFixed(2),

                    refund_amount: "0.00",

                    outstanding_amount: balance.toFixed(2)
                }
            }
        });

    } catch (error) {
        next(error);
    }
};

// UPDATE ORDER STATUS

// UPDATE ORDER STATUS
export const updateOrderStatus = async (req, res, next) => {
    const connection = await pool.getConnection();
    let transactionStarted = false;

    try {
        const orderId = Number(req.params.id);
        const userId = req.user?.id;

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const validation = statusUpdateSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid status details",
                errors: validation.error.flatten()
            });
        }

        const { status, remarks } = validation.data;

        await connection.beginTransaction();
        transactionStarted = true;

        // Lock order to prevent concurrent payment/status updates
        const [orders] = await connection.execute(
            `SELECT id, order_status, grand_total
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (!orders.length) {
            throw Object.assign(
                new Error("Order not found"),
                { statusCode: 404 }
            );
        }

        const order = orders[0];
        const oldStatus = order.order_status;

        // Allowed status transitions
        const allowedTransitions = {
            RECEIVED: ["PROCESSING", "CANCELLED"],
            PROCESSING: ["READY", "CANCELLED"],
            READY: ["DELIVERED", "CANCELLED"],
            DELIVERED: [],
            CANCELLED: []
        };

        if (!allowedTransitions[oldStatus]?.includes(status)) {
            throw Object.assign(
                new Error(
                    `Cannot change order status from ${oldStatus} to ${status}`
                ),
                { statusCode: 400 }
            );
        }

        // Verify logged-in user
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ? AND is_active = 1`,
            [userId]
        );

        if (!users.length) {
            throw Object.assign(
                new Error("Invalid user"),
                { statusCode: 400 }
            );
        }

        let cancellationCharge = new Decimal(0);
        let cancellationWaived = new Decimal(0);
        let historyRemarks = remarks || null;

        if (status === "CANCELLED") {

            // Get all payments already received
            const [paymentRows] = await connection.execute(
                `SELECT COALESCE(SUM(amount), 0) AS total_paid
                 FROM payments
                 WHERE order_id = ?`,
                [orderId]
            );

            const totalPaid = new Decimal(
                paymentRows[0].total_paid || 0
            );

            const grandTotal = new Decimal(order.grand_total);

            // Entire amount received becomes cancellation charge
            cancellationCharge = totalPaid;

            // Remaining unpaid amount is waived
            cancellationWaived = Decimal.max(
                grandTotal.minus(totalPaid),
                0
            );

            const cancellationRemarks =
                remarks ||
                "Order cancelled. Amount paid retained as cancellation charge.";

            // Save cancellation financial details
            await connection.execute(
                `UPDATE orders
                 SET order_status = 'CANCELLED',
                     cancellation_charge_amount = ?,
                     cancellation_waived_amount = ?,
                     cancelled_at = CURRENT_TIMESTAMP,
                     cancelled_by = ?,
                     cancellation_remarks = ?
                 WHERE id = ?`,
                [
                    cancellationCharge.toFixed(2),
                    cancellationWaived.toFixed(2),
                    userId,
                    cancellationRemarks,
                    orderId
                ]
            );

            historyRemarks = cancellationRemarks;

        } else {

            // Normal status update
            await connection.execute(
                `UPDATE orders
                 SET order_status = ?,
                     delivered_at = CASE
                        WHEN ? = 'DELIVERED'
                        THEN CURRENT_TIMESTAMP
                        ELSE delivered_at
                     END
                 WHERE id = ?`,
                [status, status, orderId]
            );
        }

        // Save status history
        await connection.execute(
            `INSERT INTO order_status_history (
                order_id,
                old_status,
                new_status,
                changed_by,
                remarks
            )
            VALUES (?, ?, ?, ?, ?)`,
            [
                orderId,
                oldStatus,
                status,
                userId,
                historyRemarks
            ]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: status === "CANCELLED"
                ? "Order cancelled successfully. Payment retained as cancellation charge."
                : "Order status updated successfully",

            data: {
                order_id: orderId,
                old_status: oldStatus,
                new_status: status,

                ...(status === "CANCELLED" && {
                    cancellation_charge_amount:
                        cancellationCharge.toFixed(2),

                    cancellation_waived_amount:
                        cancellationWaived.toFixed(2),

                    refund_amount: "0.00",
                    outstanding_amount: "0.00"
                })
            }
        });

    } catch (error) {
        if (transactionStarted) {
            await connection.rollback();
        }

        next(error);

    } finally {
        connection.release();
    }
};


// GET ORDER STATUS HISTORY
export const getOrderStatusHistory = async (req, res, next) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        const [orders] = await pool.execute(
            `SELECT id FROM orders WHERE id = ?`,
            [orderId]
        );

        if (!orders.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const [history] = await pool.execute(
            `SELECT
                h.id,
                h.old_status,
                h.new_status,
                h.remarks,
                h.changed_at,
                u.name AS changed_by_name
             FROM order_status_history h
             LEFT JOIN users u ON u.id = h.changed_by
             WHERE h.order_id = ?
             ORDER BY h.changed_at DESC, h.id DESC`,
            [orderId]
        );

        return res.status(200).json({
            success: true,
            data: history
        });

    } catch (error) {
        next(error);
    }
};