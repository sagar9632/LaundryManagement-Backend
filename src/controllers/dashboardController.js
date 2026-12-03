
import pool from "../config/database.js";
import { z } from "zod";

const dateSchema = z.string().regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Date must be in YYYY-MM-DD format"
);

const reportQuerySchema = z.object({
    from: dateSchema,
    to: dateSchema
});

const validDate = (value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
};

// DASHBOARD SUMMARY
export const getDashboardSummary = async (req, res, next) => {
    try {
        const [[customers]] = await pool.execute(
            `SELECT COUNT(*) AS total_customers
             FROM customers
             WHERE is_active = 1`
        );

        const [[services]] = await pool.execute(
            `SELECT COUNT(*) AS total_services
             FROM services
             WHERE is_active = 1`
        );

        const [[orders]] = await pool.execute(
            `SELECT
                COUNT(*) AS total_orders,
                SUM(CASE WHEN DATE(order_date) = CURDATE()
                    THEN 1 ELSE 0 END) AS today_orders,
                COALESCE(SUM(CASE WHEN order_status = 'RECEIVED'
                    THEN 1 ELSE 0 END), 0) AS received_orders,
                COALESCE(SUM(CASE WHEN order_status = 'PROCESSING'
                    THEN 1 ELSE 0 END), 0) AS processing_orders,
                COALESCE(SUM(CASE WHEN order_status = 'READY'
                    THEN 1 ELSE 0 END), 0) AS ready_orders,
                COALESCE(SUM(CASE WHEN order_status = 'DELIVERED'
                    THEN 1 ELSE 0 END), 0) AS delivered_orders,
                COALESCE(SUM(CASE WHEN order_status = 'CANCELLED'
                    THEN 1 ELSE 0 END), 0) AS cancelled_orders
             FROM orders`
        );

        const [[collections]] = await pool.execute(
            `SELECT
                COALESCE(SUM(amount), 0) AS total_collected,
                COALESCE(
                    SUM(
                        CASE WHEN DATE(payment_date) = CURDATE()
                        THEN amount ELSE 0 END
                    ), 0
                ) AS today_collection
             FROM payments`
        );

        const [[outstanding]] = await pool.execute(
            `SELECT
                COALESCE(
                    SUM(
                        GREATEST(
                            o.grand_total - COALESCE(p.total_paid, 0),
                            0
                        )
                    ), 0
                ) AS outstanding_balance
             FROM orders o
             LEFT JOIN (
                SELECT order_id, SUM(amount) AS total_paid
                FROM payments
                GROUP BY order_id
             ) p ON p.order_id = o.id
             WHERE o.order_status != 'CANCELLED'`
        );

        return res.json({
            success: true,
            data: {
                total_customers: Number(customers.total_customers || 0),
                total_services: Number(services.total_services || 0),
                total_orders: Number(orders.total_orders || 0),
                today_orders: Number(orders.today_orders || 0),

                total_collected: Number(collections.total_collected || 0),
                today_collection: Number(collections.today_collection || 0),
                outstanding_balance: Number(outstanding.outstanding_balance || 0),

                order_status: {
                    received: Number(orders.received_orders || 0),
                    processing: Number(orders.processing_orders || 0),
                    ready: Number(orders.ready_orders || 0),
                    delivered: Number(orders.delivered_orders || 0),
                    cancelled: Number(orders.cancelled_orders || 0)
                }
            }
        });

    } catch (error) {
        next(error);
    }
};


// REVENUE / COLLECTION CHART
export const getDashboardRevenue = async (req, res, next) => {
    try {
        const period = req.query.period === "monthly"
            ? "monthly"
            : "daily";

        let query;

        if (period === "monthly") {
            query = `
                SELECT
                    DATE_FORMAT(payment_date, '%Y-%m') AS period,
                    DATE_FORMAT(payment_date, '%b %Y') AS label,
                    COALESCE(SUM(amount), 0) AS collection
                FROM payments
                WHERE payment_date >= DATE_SUB(
                    CURDATE(), INTERVAL 11 MONTH
                )
                GROUP BY DATE_FORMAT(payment_date, '%Y-%m')
                ORDER BY period ASC
            `;
        } else {
            query = `
                SELECT
                    DATE_FORMAT(payment_date, '%Y-%m-%d') AS period,
                    DATE_FORMAT(payment_date, '%d %b') AS label,
                    COALESCE(SUM(amount), 0) AS collection
                FROM payments
                WHERE payment_date >= DATE_SUB(
                    CURDATE(), INTERVAL 6 DAY
                )
                GROUP BY DATE(payment_date)
                ORDER BY period ASC
            `;
        }

        const [rows] = await pool.execute(query);

        return res.json({
            success: true,
            data: rows.map((row) => ({
                period: row.period,
                label: row.label,
                collection: Number(row.collection || 0)
            }))
        });

    } catch (error) {
        next(error);
    }
};


// ORDER STATUS SUMMARY
export const getDashboardOrderStatus = async (req, res, next) => {
    try {
        const [rows] = await pool.execute(
            `SELECT
                order_status,
                COUNT(*) AS total
             FROM orders
             GROUP BY order_status
             ORDER BY order_status`
        );

        return res.json({
            success: true,
            data: rows.map((row) => ({
                status: row.order_status,
                total: Number(row.total)
            }))
        });

    } catch (error) {
        next(error);
    }
};


// RECENT ORDERS AND PAYMENTS
export const getDashboardRecent = async (req, res, next) => {
    try {
        const [recentOrders] = await pool.execute(
            `SELECT
                o.id,
                o.invoice_no,
                o.order_date,
                o.grand_total,
                o.order_status,
                c.name AS customer_name,
                COALESCE(p.total_paid, 0) AS total_paid,
                GREATEST(
                    o.grand_total - COALESCE(p.total_paid, 0),
                    0
                ) AS balance_amount
             FROM orders o
             INNER JOIN customers c ON c.id = o.customer_id
             LEFT JOIN (
                SELECT order_id, SUM(amount) AS total_paid
                FROM payments
                GROUP BY order_id
             ) p ON p.order_id = o.id
             ORDER BY o.order_date DESC, o.id DESC
             LIMIT 8`
        );

        const [recentPayments] = await pool.execute(
            `SELECT
                p.id,
                p.payment_receipt_no,
                p.amount,
                p.payment_method,
                p.payment_date,
                o.invoice_no,
                c.name AS customer_name,
                u.name AS received_by_name
             FROM payments p
             INNER JOIN orders o ON o.id = p.order_id
             INNER JOIN customers c ON c.id = o.customer_id
             INNER JOIN users u ON u.id = p.received_by
             ORDER BY p.payment_date DESC, p.id DESC
             LIMIT 8`
        );

        return res.json({
            success: true,
            data: {
                recent_orders: recentOrders.map((row) => ({
                    ...row,
                    grand_total: Number(row.grand_total),
                    total_paid: Number(row.total_paid),
                    balance_amount: Number(row.balance_amount)
                })),
                recent_payments: recentPayments.map((row) => ({
                    ...row,
                    amount: Number(row.amount)
                }))
            }
        });

    } catch (error) {
        next(error);
    }
};


// DATE-WISE REPORT
export const getDashboardReports = async (req, res, next) => {
    try {
        const validation = reportQuerySchema.safeParse(req.query);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid from and to dates",
                errors: validation.error.flatten()
            });
        }

        const { from, to } = validation.data;

        if (!validDate(from) || !validDate(to) || from > to) {
            return res.status(400).json({
                success: false,
                message: "Invalid date range"
            });
        }

        const [orderRows] = await pool.execute(
            `SELECT
                COUNT(*) AS total_orders,
                COALESCE(SUM(subtotal), 0) AS subtotal,
                COALESCE(SUM(discount_amount), 0) AS discount_amount,
                COALESCE(SUM(tax_amount), 0) AS tax_amount,
                COALESCE(SUM(grand_total), 0) AS grand_total
             FROM orders
             WHERE order_date >= ?
               AND order_date < DATE_ADD(?, INTERVAL 1 DAY)
               AND order_status != 'CANCELLED'`,
            [from, to]
        );

        const [paymentRows] = await pool.execute(
            `SELECT
                COUNT(*) AS payment_count,
                COALESCE(SUM(amount), 0) AS total_collection
             FROM payments
             WHERE payment_date >= ?
               AND payment_date < DATE_ADD(?, INTERVAL 1 DAY)`,
            [from, to]
        );

        const [dailyRows] = await pool.execute(
            `SELECT
                DATE(payment_date) AS payment_day,
                COALESCE(SUM(amount), 0) AS collection
             FROM payments
             WHERE payment_date >= ?
               AND payment_date < DATE_ADD(?, INTERVAL 1 DAY)
             GROUP BY DATE(payment_date)
             ORDER BY payment_day`,
            [from, to]
        );

        const [methodRows] = await pool.execute(
            `SELECT
                payment_method,
                COUNT(*) AS payment_count,
                COALESCE(SUM(amount), 0) AS total_amount
             FROM payments
             WHERE payment_date >= ?
               AND payment_date < DATE_ADD(?, INTERVAL 1 DAY)
             GROUP BY payment_method
             ORDER BY total_amount DESC`,
            [from, to]
        );

        return res.json({
            success: true,
            data: {
                from,
                to,

                orders: {
                    total_orders: Number(orderRows[0].total_orders || 0),
                    subtotal: Number(orderRows[0].subtotal || 0),
                    discount_amount: Number(orderRows[0].discount_amount || 0),
                    tax_amount: Number(orderRows[0].tax_amount || 0),
                    grand_total: Number(orderRows[0].grand_total || 0)
                },

                payments: {
                    payment_count: Number(paymentRows[0].payment_count || 0),
                    total_collection: Number(paymentRows[0].total_collection || 0)
                },

                daily_collection: dailyRows.map((row) => ({
                    date: row.payment_day,
                    collection: Number(row.collection || 0)
                })),

                payment_methods: methodRows.map((row) => ({
                    method: row.payment_method,
                    payment_count: Number(row.payment_count),
                    total_amount: Number(row.total_amount || 0)
                }))
            }
        });

    } catch (error) {
        next(error);
    }
};
