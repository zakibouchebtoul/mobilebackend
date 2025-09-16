const Brand = require('../models/brandModel');

// @desc    Get all brands
// @route   GET /api/brands
exports.getBrands = async (req, res) => {
  try {
    const brands = await Brand.find();
    res.json(brands);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc    Create a new brand
// @route   POST /api/brands
exports.createBrand = async (req, res) => {
  try {
    const { name, logo } = req.body;
    const brand = await Brand.create({ name, logo });
    res.status(201).json(brand);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// @desc    Delete a brand
// @route   DELETE /api/brands/:id
exports.deleteBrand = async (req, res) => {
  try {
    const brand = await Brand.findByIdAndDelete(req.params.id);
    if (!brand) return res.status(404).json({ message: 'Brand not found' });
    res.json({ message: 'Brand deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
