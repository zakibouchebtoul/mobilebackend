const { validateBody } = require('../auth/authMiddleware');
const Product = require('../models/Product');
const fs = require("fs");
const path = require("path");

function calculateSpecRating(characteristics) {
  let score = 0;

  const ram = parseFloat(characteristics.ram || 0); // use parseFloat for decimals
  const rom = parseFloat(characteristics.rom || 0);

  // RAM weighting (60% of spec score, max 3 stars total)
  if (ram >= 12) score += 3 * 0.6;
  else if (ram >= 8) score += 2.8 * 0.6;
  else if (ram >= 6) score += 2.5 * 0.6;
  else if (ram >= 4) score += 2.2 * 0.6;
  else score += 2 * 0.6;

  // ROM weighting (40% of spec score, max 3 stars total)
  if (rom >= 256) score += 3 * 0.4;
  else if (rom >= 128) score += 2.8 * 0.4;
  else if (rom >= 64) score += 2.5 * 0.4;
  else score += 2.2 * 0.4;

  return score; // keep full decimal precision
}


function getDisplayedRating(specRating, userRating) {
  const userPart = (userRating / 5) * 2; // scale 0–5 user rating to 0–2 stars
  return parseFloat(Math.min(5, specRating + userPart).toFixed(2));
}


exports.addReview = async (req, res) => {
  try {
    const productId = req.params.id;
    const { rating } = req.body;
    const userId = req.user._id;

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Check if user already reviewed
    const existingReviewIndex = product.reviews.findIndex(
      (r) => r.user.toString() === userId.toString()
    );

    if (existingReviewIndex !== -1) {
      // Update existing rating
      product.reviews[existingReviewIndex].rating = rating;
    } else {
      // Add new review
      product.reviews.push({ user: userId, rating });
    }

    // Recalculate average rating
    const total = product.reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = total / product.reviews.length;

    product.userRating = parseFloat(averageRating.toFixed(2));
    product.ratingsCount = product.reviews.length;
    product.displayedRating = getDisplayedRating(product.specRating, product.userRating);

    await product.save();

    res.status(201).json(product);
  } catch (err) {
    console.error("Error in addReview:", err);
    res.status(500).json({ message: err.message });
  }
};

// Get all products (Admin only)
exports.getAllProductsAdmin = async (req, res) => {
  try {
    // Admin should see ALL products, including pending & rejected
    const products = await Product.find()
      .populate('brand')
      .populate('owner', 'firstName lastName');

    res.status(200).json(products);
  } catch (err) {
    console.error("Error in getAllProductsAdmin:", err);
    res.status(500).json({ message: err.message });
  }
};

// Create new product
exports.createProduct = async (req, res) => {
  const User = require('../models/User'); // adjust the path to your models folder

  try {
    const {
      name,
      description,
      price,
      characteristics,
      brand,
      deliveryType,
      location,
      phoneNumber,
    } = req.body;

    let imagePaths = [];
    if (req.files && Array.isArray(req.files)) {
      imagePaths = req.files.map(file => `/uploads/${file.filename}`);
    }
    console.log(req.user._id);

    const parsedCharacteristics = JSON.parse(characteristics);
    const specRating = calculateSpecRating(parsedCharacteristics);
    console.log(parsedCharacteristics)
    const product = await Product.create({
      name,
      description,
      images: imagePaths,
      price,
      characteristics: parsedCharacteristics,
      brand,
      deliveryType,
      location,
      phoneNumber,
      owner: req.user._id,
      specRating,
      userRating: 0, // new field
      displayedRating: specRating,
      isAutoRating: true
    });

    await User.findByIdAndUpdate(
      req.user._id,
      { $push: { products: product._id } },
      { new: true }
    );

    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Get all products
exports.getAllProducts = async (req, res) => {
  try {
    const products = await Product.find({ status: { $nin: ['pending', 'rejected'] } }).populate('brand').populate('owner', 'firstName lastName');
    console.log(products.length)
    res.json(products);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Get single product by ID
exports.getProductById = async (req, res) => {
  try {
    // hadi thab ma tverifich el status beli aw me9boul nahi w roud el code hada el gdim
    // const product = await Product.findById(req.params.id)
    //   .populate('brand')
    //   .populate('owner', 'firstName lastName');

    const product = await Product.findOne({
      _id: req.params.id,
      status: { $nin: ['pending', 'rejected'] }
    })
      .populate('brand')
      .populate('owner', 'firstName lastName');

    if (!product) return res.status(404).json({ message: 'Product not found' });

    product.views += 1;
    await product.save();

    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Delete product (only by owner)
exports.deleteProduct = async (req, res) => {
  const User = require("../models/User");
const Conversation = require("../models/conversationModel");
const Comment = require("../models/commentModel");
  try {
    const { productId } = req.params;

    // 1. Delete product itself
    await Product.findByIdAndDelete(productId);

    // 2. Remove product from all users' products & likedProducts
    await User.updateMany(
      { $or: [{ products: productId }, { likedProducts: productId }] },
      {
        $pull: {
          products: productId,
          likedProducts: productId
        }
      }
    );

    // 3. Remove product from Conversations
    await Conversation.updateMany(
      { product: productId },
      { $unset: { product: "" } } // or $pull if it's in an array
    );

    // 4. Remove product from Comments
    await Comment.updateMany(
      { product: productId },
      { $unset: { product: "" } } // or $pull if it's in an array
    );

    res.json({ message: "Product deleted everywhere successfully!" });
  } catch (error) {
    console.error("Delete Product Error:", error);
    res.status(500).json({ message: "Server error while deleting product" });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    validateBody(req.body, [], true, ["name", "description", "price", "characteristics", "deliveryType", "location", "brand", "imageIndexes", "phoneNumber"]);
    const imageIndexes = req.body.imageIndexes
    const { id } = req.params;
    const { characteristics } = req.body;

    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ message: "Produit non trouvé" });
    }
    if (product.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Non autorisé" });
    }

    if (characteristics) {
      const parsed = JSON.parse(characteristics);
      req.body.characteristics = parsed;
      const specRating = calculateSpecRating(parsed);
      req.body.specRating = specRating;
    }

    const updateinfo = Object.keys(req.body)
    updateinfo.forEach(update => product[update] = req.body[update])

    if (req.files && req.files.length > 0) {
      // body doit contenir les indexes correspondants
      const indexes = JSON.parse(imageIndexes || "[]");

      if (indexes.length !== req.files.length) {
        return res.status(400).json({
          message: "Le nombre de fichiers ne correspond pas au nombre d'indexes"
        });
      }

      req.files.forEach((file, i) => {
        const targetIndex = indexes[i];

        if (product.images[targetIndex]) {
          const oldPath = path.join(
            __dirname,
            "..",
            "public",
            product.images[targetIndex]
          );
          if (fs.existsSync(oldPath)) {
            fs.unlinkSync(oldPath);
          }
        }

        product.images[targetIndex] = `/uploads/${file.filename}`;
      });
    }

    await product.save()
    res.status(200).json({ product });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
}

exports.approveProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (product.status !== "pending") {
      return res.status(400).json({ message: 'Only pending products can be approved' });
    }
    product.status = "approved";
    await product.save();
    res.json({ message: 'Product approved', product });
  } catch (err) {
    next(err);
  }
}

exports.rejectProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (product.status !== "pending") {
      return res.status(400).json({ message: 'Only pending products can be approved' });
    }
    product.status = "rejected";
    await product.save();
    res.json({ message: 'Product rejected', product });
  } catch (err) {
    next(err);
  }
}