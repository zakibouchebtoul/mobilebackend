const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, trim: true },
    lastName: { type: String, trim: true },
    profilePicture: { type: String ,default:"/uploads/user.png"},
    email: {
      type: String,
      lowercase: true,
      trim: true,
      unique: true,
      sparse: true
    },
    provider: {
      type: String,
      enum: ['google', 'facebook', 'apple'],
      required: true
    },
    providerId: {
      type: String,
      required: true,
      unique: true
    },
    phone: { type: String ,minlength:10, maxlength:10},
    location: { type: String },
    role: {
      type: String,
      enum: ['client', 'seller', 'both', 'admin'],
      default: 'client'
    },
    likedProducts: [
      { type: mongoose.Schema.Types.ObjectId, ref: 'Product' }
    ],
    products: [
      { type: mongoose.Schema.Types.ObjectId, ref: 'Product' }
    ],
    isConnected : { type: Boolean, default: false },
    lastConnection: { type: Date },
    userRating: { type: Number, default: 0 },
    likesCount: { type: Number, default: 0 }
  },
  { timestamps: true }
);


userSchema.methods.calculateRating = async function () {
  const Product = require('./Product');

  // Fresh fetch to avoid stale populated values
  const ownedProducts = await Product.find({ _id: { $in: this.products } });
  const likedCount = this.likedProducts.length;

  // --- BASELINE (fixed) ---
  // baseline rating only comes from product *existence*, not their reviews
  let baselineRating = 1; // every seller starts at least with 1 star baseline

  // --- LIKES BOOST ---
  const likesBoost = Math.min(likedCount / 10, 2); 

  // --- REVIEWS BOOST ---
  let reviewsBoost = 0;
  if (ownedProducts.length > 0) {
    const totalRating = ownedProducts.reduce((sum, p) => sum + (p.userRating || 0), 0);
    const avgProductRating = totalRating / ownedProducts.length;

    reviewsBoost = (avgProductRating / 5) * 2; 
  }

  // --- FINAL RATING ---
  let finalRating = baselineRating + likesBoost + reviewsBoost;

  // cap between 0 - 5 stars
  if (finalRating > 5) finalRating = 5;

  if (finalRating < this.userRating) {
    finalRating = this.userRating;
  }

  this.userRating = Number(finalRating.toFixed(2));
};


module.exports = mongoose.model('User', userSchema);
