
import express from "express";

import {
    getUsers,
    getUserById,
    createUser,
    updateUser,
    updateUserStatus,
    resetUserPassword
} from "../controllers/userController.js";

import { authenticateToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Authentication required for all user management APIs.
router.use(authenticateToken);

// Only ADMIN can access these routes.
const requireAdmin = (req, res, next) => {
    if (req.user?.role !== "ADMIN") {
        return res.status(403).json({
            success: false,
            message: "Access denied. ADMIN permission required."
        });
    }

    next();
};

router.use(requireAdmin);

router.get("/", getUsers);
router.get("/:id", getUserById);
router.post("/", createUser);
router.put("/:id", updateUser);
router.patch("/:id/status", updateUserStatus);
router.patch("/:id/password", resetUserPassword);

export default router;
