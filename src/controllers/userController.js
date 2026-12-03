
import pool from "../config/database.js";
import bcrypt from "bcrypt";
import { z } from "zod";

const roles = ["ADMIN", "MANAGER", "STAFF", "CASHIER"];

const createUserSchema = z.object({
    name: z.string().trim().min(2).max(100),
    username: z.string().trim().min(3).max(50)
        .regex(/^[a-zA-Z0-9_.-]+$/, "Invalid username format"),
    password: z.string().min(8).max(72),
    role: z.enum(roles).default("STAFF")
});

const updateUserSchema = z.object({
    name: z.string().trim().min(2).max(100),
    username: z.string().trim().min(3).max(50)
        .regex(/^[a-zA-Z0-9_.-]+$/, "Invalid username format"),
    role: z.enum(roles)
});

const passwordSchema = z.object({
    password: z.string().min(8).max(72)
});

const idSchema = z.coerce.number().int().positive();

const handleError = (res, error) => {
    console.error("User Management Error:", error);

    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            message: "Username already exists."
        });
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error."
    });
};

// GET /api/users
export const getUsers = async (req, res) => {
    try {
        const [users] = await pool.execute(`
            SELECT id, name, username, role, is_active, created_at
            FROM users
            ORDER BY id DESC
        `);

        return res.json({
            success: true,
            data: users
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// GET /api/users/:id
export const getUserById = async (req, res) => {
    try {
        const parsedId = idSchema.safeParse(req.params.id);

        if (!parsedId.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const [users] = await pool.execute(`
            SELECT id, name, username, role, is_active, created_at
            FROM users
            WHERE id = ?
            LIMIT 1
        `, [parsedId.data]);

        if (!users.length) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.json({
            success: true,
            data: users[0]
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// POST /api/users
export const createUser = async (req, res) => {
    try {
        const parsed = createUserSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user details.",
                errors: parsed.error.issues
            });
        }

        const { name, username, password, role } = parsed.data;

        const [existing] = await pool.execute(
            "SELECT id FROM users WHERE username = ? LIMIT 1",
            [username]
        );

        if (existing.length) {
            return res.status(409).json({
                success: false,
                message: "Username already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await pool.execute(`
            INSERT INTO users (name, username, password_hash, role, is_active)
            VALUES (?, ?, ?, ?, 1)
        `, [name, username, passwordHash, role]);

        return res.status(201).json({
            success: true,
            message: "User created successfully.",
            data: {
                id: result.insertId,
                name,
                username,
                role,
                is_active: 1
            }
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// PUT /api/users/:id
export const updateUser = async (req, res) => {
    try {
        const parsedId = idSchema.safeParse(req.params.id);
        const parsedBody = updateUserSchema.safeParse(req.body);

        if (!parsedId.success || !parsedBody.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user details.",
                errors: parsedBody.success ? [] : parsedBody.error.issues
            });
        }

        const { name, username, role } = parsedBody.data;
        const userId = parsedId.data;

        const [existingUser] = await pool.execute(
            "SELECT id FROM users WHERE id = ? LIMIT 1",
            [userId]
        );

        if (!existingUser.length) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const [duplicate] = await pool.execute(
            "SELECT id FROM users WHERE username = ? AND id <> ? LIMIT 1",
            [username, userId]
        );

        if (duplicate.length) {
            return res.status(409).json({
                success: false,
                message: "Username already exists."
            });
        }

        // Prevent an admin from removing their own ADMIN role.
        if (
            Number(req.user.id) === userId &&
            role !== "ADMIN"
        ) {
            return res.status(400).json({
                success: false,
                message: "You cannot remove your own ADMIN role."
            });
        }

        await pool.execute(`
            UPDATE users
            SET name = ?, username = ?, role = ?
            WHERE id = ?
        `, [name, username, role, userId]);

        return res.json({
            success: true,
            message: "User updated successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// PATCH /api/users/:id/status
export const updateUserStatus = async (req, res) => {
    let connection;

    try {
        const parsedId = idSchema.safeParse(req.params.id);

        const parsedBody = z.object({
            is_active: z.boolean()
        }).safeParse(req.body);

        if (!parsedId.success || !parsedBody.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID or status."
            });
        }

        const userId = parsedId.data;
        const { is_active } = parsedBody.data;

        if (Number(req.user.id) === userId && !is_active) {
            return res.status(400).json({
                success: false,
                message: "You cannot deactivate your own account."
            });
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [users] = await connection.execute(
            "SELECT id, role, is_active FROM users WHERE id = ? FOR UPDATE",
            [userId]
        );

        if (!users.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const targetUser = users[0];

        // Prevent deactivation of the last active administrator.
        if (
            targetUser.role === "ADMIN" &&
            Number(targetUser.is_active) === 1 &&
            !is_active
        ) {
            const [admins] = await connection.execute(`
                SELECT id
                FROM users
                WHERE role = 'ADMIN' AND is_active = 1
                FOR UPDATE
            `);

            if (admins.length <= 1) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "At least one active ADMIN account is required."
                });
            }
        }

        await connection.execute(
            "UPDATE users SET is_active = ? WHERE id = ?",
            [is_active ? 1 : 0, userId]
        );

        await connection.commit();

        return res.json({
            success: true,
            message: is_active
                ? "User activated successfully."
                : "User deactivated successfully."
        });
    } catch (error) {
        if (connection) await connection.rollback();
        return handleError(res, error);
    } finally {
        if (connection) connection.release();
    }
};

// PATCH /api/users/:id/password
export const resetUserPassword = async (req, res) => {
    try {
        const parsedId = idSchema.safeParse(req.params.id);
        const parsedBody = passwordSchema.safeParse(req.body);

        if (!parsedId.success || !parsedBody.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID or password.",
                errors: parsedBody.success ? [] : parsedBody.error.issues
            });
        }

        const userId = parsedId.data;

        const [users] = await pool.execute(
            "SELECT id FROM users WHERE id = ? LIMIT 1",
            [userId]
        );

        if (!users.length) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const passwordHash = await bcrypt.hash(
            parsedBody.data.password,
            12
        );

        await pool.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            [passwordHash, userId]
        );

        return res.json({
            success: true,
            message: "Password reset successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};
