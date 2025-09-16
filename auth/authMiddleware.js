const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      console.log("Decoded JWT:", decoded); // ✅ Debugging line

      const user = await User.findById(decoded.id).select('-__v');

      if (!user) {
        console.log("User not found for id:", decoded.id);
        return res.status(401).json({ message: 'User not found' });
      }
      req.user = user;
      return next();
    } catch (err) {
      console.error("JWT error:", err.message);
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
  }

  res.status(401).json({ message: 'Authentication required' });
};

const restrict = (...role) => {
  return (req, res, next) => {
    if (!role.includes(req.user.role)) {
      res.status(403).json({ message: 'Access forbidden: insufficient rights' });
      return;
    }
    next();
  }
}

const validateBody = (obj, requiredFields = [], strict = false, fields = null) => {
  const bodyKeys = Object.keys(obj);

  // 1) Vérifier les champs manquants
  const missing = requiredFields.filter(field => !bodyKeys.includes(field));

  // 2) Déterminer la liste des champs autorisés
  let allowedFields = [...requiredFields];
  if (fields && Array.isArray(fields)) {
    allowedFields = [...allowedFields, ...fields];
  }

  // 3) Vérifier les champs en trop si strict
  const extra = strict ? bodyKeys.filter(field => !allowedFields.includes(field)) : [];

  // 4) Si problème => erreur
  if (missing.length > 0 || (strict && extra.length > 0)) {
    let message = '';

    if (missing.length > 0) {
      message += `Champs manquants: ${missing.join(', ')}. `;
    }
    if (strict && extra.length > 0) {
      message += `Champs en trop: ${extra.join(', ')}.`;
    }

    throw new Error(message.trim());
  }
};




module.exports = { protect, restrict, validateBody };
