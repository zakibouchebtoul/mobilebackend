const express = require("express");
const router = express.Router();
const commentController = require("../controllers/commentController");
const { protect } = require("../auth/authMiddleware"); // Example auth middleware

// Add comment
router.post("/", protect, commentController.addComment);

// Get comments for a product
router.get("/:productId", commentController.getCommentsByProduct);

// Delete comment
router.delete("/:commentId", protect, commentController.deleteComment);

module.exports = router;
