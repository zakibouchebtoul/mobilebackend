const Conversation = require("../models/conversationModel");
const Message = require("../models/messagesModel");
const getAllMessages = async (req, res, next) => {
    try {
        const conversation = await Conversation.find({ $or: [{ owner: req.user._id }, { client: req.user._id }] })
            .populate("conversation") // Récupère les messages
            .populate("owner client product"); // Récupère les infos liées

        res.status(200).send(conversation);
    } catch (error) {
        console.error("Error fetching messages:", error);
        res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = { getAllMessages };