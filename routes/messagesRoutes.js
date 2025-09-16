const express = require("express");
const message = express.Router();
const { protect } = require("../auth/authMiddleware");
const { getAllMessages } = require("../controllers/messageController");
const upload = require("../middlewares/upload");


message.get("/", protect,getAllMessages);

message.post('/upload', protect ,upload.single('image'), (req, res) => {
    const fileUrl = `/uploads/${req.file.filename}`;
    res.status(200).json({ url: fileUrl });
});


module.exports = message;