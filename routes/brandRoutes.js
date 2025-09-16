const express = require('express');
const router = express.Router();
const {
  getBrands,
  createBrand,
  deleteBrand,
} = require('../controllers/brandController');
const { protect } = require('../auth/authMiddleware');

// Public: GET all brands
router.get('/', getBrands);

// Protected: Create & delete
router.post('/', protect, createBrand);
router.delete('/:id', protect, deleteBrand);

module.exports = router;
