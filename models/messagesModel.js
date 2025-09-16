const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
    {
        sender: {
            type: String,
            required: true,
            enum: ['owner', 'client']
        },
        content: {
            type: String,
            trim: true
        },
        read: {
            type: Boolean,
            default: false
        },
        type:{
            type: String,
            enum: ['text', 'image'],
            default: 'text'
        },
        url:{
            type: String,
            trim: true,
            default: ''
        }
    },{
        timestamps: true
    }
)

const Message = mongoose.model('Message', messageSchema);
module.exports = Message;