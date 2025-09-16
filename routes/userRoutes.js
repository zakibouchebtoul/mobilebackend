const express = require('express');
const { oauthLoginOrRegister, getLikedProducts, toggleLikeProduct, getUserById, getUserProducts, updateUser } = require('../controllers/userController');
const { protect } = require('../auth/authMiddleware');
const upload = require("../middlewares/upload");
const router = express.Router();

// Single endpoint handles both login & register
router.post('/auth/oauth', oauthLoginOrRegister);

// Endpoint for retrieving liked products of a user
router.get('/users/:userId/liked-products', protect, getLikedProducts);

// Endpoint for toggling like/unlike for a product by a user
router.post('/users/:userId/like-product', protect, toggleLikeProduct);  // <-- New route for toggling like/unlike
router.get('/user/:userId', protect, getUserById);
router.get('/:userId/products', getUserProducts);
router.put('/user/', protect ,upload.array("images", 1), updateUser);

module.exports = router;