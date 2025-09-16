const Comment = require("../models/commentModel");
const Product = require("../models/Product");

// Create a new comment and link it to a product
exports.addComment = async (req, res) => {
  try {
    const { productId, text } = req.body;
    const userId = req.user.id; // from auth middleware

    // Create the comment
    let comment = await Comment.create({
      text,
      user: userId,
      product: productId,
    });

    // Populate the user so frontend has firstName/lastName
    comment = await comment.populate("user");

    // Push comment ID into product's comments array
    await Product.findByIdAndUpdate(productId, { $push: { comments: comment._id } });

    res.status(201).json({ success: true, comment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


// Get all comments for a product
exports.getCommentsByProduct = async (req, res) => {
  try {
    const { productId } = req.params;

    const comments = await Comment.find({ product: productId })
      .populate("user")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, comments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { commentId } = req.params;

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: "Comment not found" });
    }

    // Remove from product.comments
    await Product.findByIdAndUpdate(comment.product, {
      $pull: { comments: comment._id },
    });

    // Delete comment
    await comment.deleteOne();

    res.status(200).json({ success: true, message: "Comment deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
