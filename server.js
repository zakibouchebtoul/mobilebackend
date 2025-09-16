const mongoose = require('mongoose');
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
dotenv.config();
const userRoutes = require('./routes/userRoutes');
const brandRoutes = require('./routes/brandRoutes');
const productRoutes = require('./routes/productRoutes');
const commentRoutes = require("./routes/commentRoutes");
const messageRoutes = require("./routes/messagesRoutes");
const compareRoutes = require("./routes/compareRoutes");
const app = express();
const compression = require("compression");

const serveur = app.listen(process.env.PORT || 3000, () => {
  console.log(`app running in port ${process.env.PORT}`)
})

const io = require("socket.io")(serveur, {
  cors: {
      origin: "*",
  }
});

// Middlewares
app.use(cors());
app.use(express.json());
app.use(compression());

console.log('start routes');
// Routes
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/brands', brandRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/messages",messageRoutes)
app.use('/api/compare',compareRoutes)

console.log('end routes');

// Optimized image serving route
app.get("/uploads/:file", async (req, res) => {
  try {
    const filePath = path.join(__dirname, "public", "uploads", req.params.file);

    if (!fs.existsSync(filePath)) {
      return res.status(404).send("Image not found");
    }

    res.set("Cache-Control", "public, max-age=31536000"); // cache for 1 year

    // Optional query params for custom size
    const width = parseInt(req.query.w) || 300; // default 300px
    const height = parseInt(req.query.h) || null; // keep aspect ratio if null

    const buffer = await sharp(filePath)
      .resize(width, height, { fit: "inside" })
      .webp({ quality: 80 }) // convert to smaller WebP
      .toBuffer();

    res.type("image/webp").send(buffer);
  } catch (error) {
    console.error("Image processing error:", error);
    res.status(500).send("Error processing image");
  }
});

require("./socket/chatSocket")(io);

const ts = Date.now(); 
console.log(ts)

// Connect MongoDB and Start Server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
  });