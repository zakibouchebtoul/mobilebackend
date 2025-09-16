const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { validateBody } = require('../auth/authMiddleware');
const fs = require("fs");
const path = require("path");
// JWT creator
const createToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

// REGISTER or LOGIN via OAuth provider
const oauthLoginOrRegister = async (req, res) => {
  try {
    const { provider, providerId, email, firstName, lastName } = req.body;

    if (!provider || !providerId) {
      return res.status(400).json({ message: 'Missing provider or providerId' });
    }

    let user = await User.findOne({ provider, providerId });

    // If user doesn't exist, create one
    if (!user) {
      user = await User.create({
        provider,
        providerId,
        email,
        firstName,
        lastName
      });
    }

    const token = createToken(user._id);

    res.status(200).json({
      message: 'Authentication successful',
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        provider: user.provider,
        profilePicture: user.profilePicture,
        role: user.role 
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during OAuth login/register' });
  }
};


const getUserById = async (req, res) => {
  try {
    const { userId } = req.params;

    // Populate products and likedProducts with lean()
    const user = await User.findById(userId)
      .populate({
        path: 'products',
        populate: { path: 'brand' }
      })
      .populate({
        path: 'likedProducts',
        populate: { path: 'brand' }
      })
      .lean(); // 🔹 this makes everything a plain JS object (Maps → Objects)

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Calculate total likes across all user's products
    const totalLikes = (user.products || []).reduce((sum, product) => {
      return sum + ((product.likes && product.likes.length) || 0);
    }, 0);

    // Merge totalLikes into user object
    const userWithLikes = {
      ...user,
      totalLikes
    };

    res.status(200).json({
      message: 'User retrieved successfully',
      user: userWithLikes
    });
  } catch (error) {
    console.error('Error in getUserById:', error);
    res.status(500).json({ message: 'Server error' });
  }
};



const getLikedProducts = async (req, res) => {
  try {
    const { userId } = req.params; // Assume you're passing userId in the route parameter

    // Find the user and populate liked products
    const user = await User.findById(userId).populate('likedProducts');

    // If the user does not exist
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Respond with the liked products
    res.status(200).json({
      message: 'Liked products retrieved successfully',
      likedProducts: user.likedProducts // This will be an array of Product objects
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error while retrieving liked products' });
  }
};

// Backend route for toggling like/unlike
const toggleLikeProduct = async (req, res) => {
  try {
    const Product = require('../models/Product');
    const { userId } = req.params;
    const { productId } = req.body;

    // Find the product, user, and product owner
    const product = await Product.findById(productId);
    const user = await User.findById(userId);
    const productOwner = await User.findById(product.owner);

    if (!product || !user || !productOwner) {
      return res.status(404).json({ message: 'Product, user, or owner not found' });
    }

    // Check if user already liked the product (in both models)
    const isProductLiked = product.likes.includes(user._id);
    const isUserLiked = user.likedProducts.includes(product._id);

    // Ensure consistency - if one is true, both should be
    if (isProductLiked !== isUserLiked) {
      console.warn('Inconsistent like state detected - fixing');
    }

    if (isProductLiked) {
      // Unlike: Remove from both models
      product.likes.pull(user._id);
      user.likedProducts.pull(product._id);

      // Decrement owner's likesCount
      productOwner.likesCount -= 1;
    } else {
      // Like: Add to both models
      product.likes.push(user._id);
      user.likedProducts.push(product._id);

      // Increment owner's likesCount
      productOwner.likesCount += 1;
    }

    // Save all changes
    await Promise.all([
      product.save(),
      user.save(),
      productOwner.save()
    ]);

    // Get updated data
    const updatedProduct = await Product.findById(productId).populate('likes', 'username email');
    const updatedUser = await User.findById(userId).populate('likedProducts');

    res.status(200).json({
      message: isProductLiked ? 'Unliked successfully' : 'Liked successfully',
      productLikes: updatedProduct.likes,
      userLikedProducts: updatedUser.likedProducts,
      likesCount: updatedProduct.likes.length
    });

  } catch (error) {
    console.error('Error in toggleLikeProduct:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
const getUserProducts = async (req, res) => {
  try {
    const { userId } = req.params;

    // Find user and populate products
    const user = await User.findById(userId).populate('products');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Return just the products array
    res.status(200).json({
      message: 'User products retrieved successfully',
      products: user.products
    });
  } catch (error) {
    console.error('Error in getUserProducts:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const updateUser = async (req, res) => {
  try {
    // zid les props li hab direlhoum update lakan hadou makfawach akteb ismhoum brk m3a last w first
    validateBody(req.body, [], true, ['firstName', 'lastName', "phone","email"]);
    const users = req.user
    if(users.provider === "google"){
      delete req.body.email;
    }
    const updateinfo = Object.keys(req.body)
    
    updateinfo.forEach(update => users[update] = req.body[update])

    if (req.files && req.files.length > 0) {
      const newImage = req.files[0];
      const newPath = `/uploads/${newImage.filename}`;

      // si l'ancienne photo existe et n'est pas l'image par défaut
      if (users.profilePicture && users.profilePicture !== "/uploads/user.png") {
        const oldPath = path.join(
          __dirname,
          "..",
          "public", users.profilePicture);
        // supprimer l’ancienne du disque si elle existe
        fs.unlink(oldPath, (err) => {
          if (err) {
            console.error("Erreur suppression ancienne image :", err.message);
          }
        });
      }
      // sauvegarder le nouveau chemin
      users.profilePicture = newPath;
    }

    await users.save()

    res.status(200).json(users);
  } catch (error) {
    console.error('Error in userModification:', error);
    res.status(error.statusCode || 500).json({
      message: error.message || 'Server error'
    });
  }
}


module.exports = {
  oauthLoginOrRegister,
  getLikedProducts,
  toggleLikeProduct,
  getUserById,
  getUserProducts,
  updateUser
};
