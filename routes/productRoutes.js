const express = require('express');
const router = express.Router();
const {
  createProduct,
  getAllProducts,
  getProductById,
  deleteProduct,
  addReview,
  approveProduct,
  rejectProduct,
  updateProduct,
  getAllProductsAdmin
} = require('../controllers/productController');
const { protect, restrict, validateBody } = require('../auth/authMiddleware');
const upload = require("../middlewares/upload");


router.get('/', getAllProducts);
router.get('/all',protect, restrict("admin"), getAllProductsAdmin);
router.get('/:id', getProductById);
router.delete('/:id', protect, deleteProduct);
router.post("/products", protect, upload.array("images", 3), createProduct);
router.put('/products/:id', protect, upload.array("images", 3),updateProduct);


router.post("/products/:id/approved", protect, restrict("admin"), approveProduct);
router.post("/products/:id/reject", protect, restrict("admin"), rejectProduct);

router.post('/:id/reviews', protect, addReview);

module.exports = router;
