const express = require('express');
const { searchProducts, compareProducts } = require('../controllers/compareController');
const router = express.Router();



router.get('/search/:query', searchProducts);

router.get('/:product1-vs-:product2',compareProducts);

module.exports = router;