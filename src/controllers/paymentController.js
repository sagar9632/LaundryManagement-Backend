
import pool from "../config/database.js";
import { z } from "zod";
import { randomUUID } from "crypto";
import Decimal from "decimal.js";

const paymentSchema = z.object({
    amount: z
        .number()
        .finite()
        .positive()
        .max(100000000)
        .refine(
        (value) => new Decimal(value).decimalPlaces() <= 2,
            "Payment amount can have maximum 2 decimal places"
        ),

    payment_method: z.enum([
        "CASH",
        "UPI",
        "CARD",
        "BANK_TRANSFER",
        "OTHER"
    ]),

    transaction_reference: z.string().trim().max(150).optional(),
    notes: z.string().trim().max(255).optional()
});

// ADD PAYMENT
export const addPayment = async (req, res, next) => {
    let connection;
    let transactionStarted = false;

    try {
        const validation = paymentSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment details",
                errors: validation.error.flatten()
            });
        }

        const orderId = Number(req.params.orderId);
        const receivedBy = Number(req.user?.id);

        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        if (!Number.isSafeInteger(receivedBy) || receivedBy <= 0) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized user"
            });
        }

        const data = validation.data;
        const paymentAmount = new Decimal(data.amount);

        connection = await pool.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Lock order to prevent concurrent payments
        const [orders] = await connection.execute(
            `SELECT id, grand_total, order_status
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

        if (order.order_status === "CANCELLED") {
            throw Object.assign(
                new Error("Cannot receive payment for cancelled order"),
                { statusCode: 400 }
            );
        }

        // Verify logged-in receiving user
        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ? AND is_active = 1`,
            [receivedBy]
        );

        if (!users.length) {
            throw Object.assign(
                new Error("Invalid receiving user"),
                { statusCode: 401 }
            );
        }

        // Calculate previously received payments
        const [paymentRows] = await connection.execute(
            `SELECT COALESCE(SUM(amount), 0) AS total_paid
             FROM payments
             WHERE order_id = ?`,
            [orderId]
        );

        const totalPaid = new Decimal(paymentRows[0].total_paid || 0);
        const grandTotal = new Decimal(order.grand_total);
        const balance = grandTotal.minus(totalPaid);

        if (balance.lte(0)) {
            throw Object.assign(
                new Error("This order is already fully paid"),
                { statusCode: 400 }
            );
        }

        if (paymentAmount.gt(balance)) {
            throw Object.assign(
                new Error(
                    `Payment exceeds outstanding balance of Rs. ${balance.toFixed(2)}`
                ),
                { statusCode: 400 }
            );
        }

        // Generate unique receipt number
        const receiptNo =
            "PAY-" +
            randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();

        // Insert payment
        const [result] = await connection.execute(
            `INSERT INTO payments (
                order_id,
                payment_receipt_no,
                amount,
                payment_method,
                transaction_reference,
                received_by,
                notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                orderId,
                receiptNo,
                paymentAmount.toFixed(2),
                data.payment_method,
                data.transaction_reference || null,
                receivedBy,
                data.notes || null
            ]
        );

        const newPaid = totalPaid.plus(paymentAmount);
        const newBalance = grandTotal.minus(newPaid);

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Payment received successfully",
            data: {
                payment_id: result.insertId,
                receipt_no: receiptNo,
                order_id: orderId,
                payment_amount: paymentAmount.toFixed(2),
                grand_total: grandTotal.toFixed(2),
                total_paid: newPaid.toFixed(2),
                balance_amount: newBalance.toFixed(2),
                payment_status: newBalance.isZero()
                    ? "PAID"
                    : "PARTIALLY_PAID"
            }
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        next(error);

    } finally {
        connection?.release();
    }
};


// GET PAYMENT HISTORY
export const getPaymentHistory = async (req, res, next) => {
    try {
        const orderId = Number(req.params.orderId);

        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        // Verify order exists
        const [orders] = await pool.execute(
            `SELECT id
             FROM orders
             WHERE id = ?`,
            [orderId]
        );

        if (!orders.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const [payments] = await pool.execute(
            `SELECT
                p.id,
                p.order_id,
                p.payment_receipt_no,
                p.amount,
                p.payment_method,
                p.transaction_reference,
                p.payment_date,
                p.notes,
                u.name AS received_by_name
             FROM payments p
             INNER JOIN users u ON u.id = p.received_by
             WHERE p.order_id = ?
             ORDER BY p.payment_date DESC, p.id DESC`,
            [orderId]
        );

        return res.json({
            success: true,
            data: payments
        });

    } catch (error) {
        next(error);
    }
};
