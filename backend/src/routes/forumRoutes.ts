import { Router } from "express";
import {
	getPosts,
	getPostById,
	createPost,
	addComment,
	updateComment,
	likePost,
	deletePost,
	updatePostCategory,
} from "../controllers/forumController.js";
import {
	authenticateToken,
	optionalAuthenticateToken,
} from "../middleware/auth.js";

const router = Router();

// Public routes (with optional auth for like status)
router.get("/", optionalAuthenticateToken, getPosts);
router.get("/:id", optionalAuthenticateToken, getPostById);
router.post("/:id/like", authenticateToken, likePost);

// Protected routes
router.post("/", authenticateToken, createPost);
router.post("/:id/comments", authenticateToken, addComment);
router.patch("/comments/:commentId", authenticateToken, updateComment);
router.patch("/:id/category", authenticateToken, updatePostCategory);
router.delete("/:id", authenticateToken, deletePost);

export default router;
