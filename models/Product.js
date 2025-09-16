const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    images: {
      type: [String],
      validate: [arrayLimit, "{PATH} must have 3 images"],
    },
    price: { type: Number, required: true },
    characteristics: {
      type: Map,
      of: String,
      default: {},
    },
    phoneNumber: { type: String, required: true },
    brand: { type: mongoose.Schema.Types.ObjectId, ref: "Brand" },
    comments: [{ type: mongoose.Schema.Types.ObjectId, ref: "Comment" }],
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    deliveryType: {
      type: String,
      enum: ["available", "inside city", "free"],
      default: "disponible",
    },
    location: { type: String, required: true },

    specRating: { 
      type: Number, 
      default: 0,
      set: v => parseFloat(parseFloat(v).toFixed(2)) 
    },
    reviews: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        rating: { type: Number, required: true },
      }
    ],
    userRating: { 
      type: Number, 
      default: 0,
      set: v => parseFloat(parseFloat(v).toFixed(2)) 
    },
    ratingsCount: { type: Number, default: 0 },
    displayedRating: { 
      type: Number, 
      default: 0,
      set: v => parseFloat(parseFloat(v).toFixed(2)) 
    },
    isAutoRating: { type: Boolean, default: true },
    views: { type: Number, default: 0 },
    isAvailable: { type: Boolean, default: true },
    status: {type: String, enum:["pending", "approved", "rejected"], default:"pending"},
  },
  { timestamps: true }
);

function arrayLimit(val) {
  return val.length === 3;
}

// ✅ No parallel saves — calculate first, then save once
productSchema.pre('save', async function (next) {
  if (this.isModified('userRating')) {
    const User = require('./User');
    const owner = await User.findById(this.owner);
    if (owner) {
      await owner.calculateRating();
      await owner.save(); // only one save here
    }
  }
  next();
});

module.exports = mongoose.model("Product", productSchema);
