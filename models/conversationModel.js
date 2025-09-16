const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        client: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        conversation: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Message',
            }
        ]
    },
    { timestamps: true }
)

const Conversation = mongoose.model('Conversation', conversationSchema);

module.exports = Conversation;