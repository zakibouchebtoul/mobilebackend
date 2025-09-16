const jwt = require("jsonwebtoken");
const Message = require("../models/messagesModel");
const Conversation = require("../models/conversationModel");
const User = require("../models/User");
const Product = require('../models/Product');
const path = require("path");
const fs = require("fs");

let userSockets = new Map();

module.exports = (io) => {
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token || socket.handshake.headers?.token;

            if (!token) {
                return next(new Error("Token manquant"));
            }

            // Vérifier le token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            if (!decoded || !decoded.id) {
                return next(new Error("Token invalide"));
            }
            const user = await User.findById(decoded.id)
            if (!user) {
                return next(new Error("user non found"));
            }

            // Attacher l'ID utilisateur à la connexion
            socket.userId = decoded.id;
            next();
        } catch (err) {
            console.error("Erreur auth socket:", err.message);
            next(new Error("no Authentification"));
        }
    });


    io.on("connection",async (socket) => {
        console.log("Client connecté:", socket.id);

        if (!userSockets.has(socket.userId)) {
            userSockets.set(socket.userId, new Set());
        }
        userSockets.get(socket.userId).add(socket.id);
        console.log(userSockets)

        if (userSockets.get(socket.userId).size === 1) {
            try {
                const user = await User.findByIdAndUpdate(
                    socket.userId,
                    { isConnected: true },
                    { new: true }
                );
        
                if (user) {
                    io.emit("userConnected", user);
                }
            } catch (err) {
                console.error("Erreur maj connexion:", err);
            }
        }
        

        // Envoi d’un message
        socket.on("sendMessage", async ({ productId, senderId, receiverId, content, type, url }) => {
            try {
                // 1) Vérif données
                if (!productId || !senderId || !receiverId || (!content && !url)) {
                    console.log("Données incomplètes");
                    return;
                }

                // 2) Vérif produit et utilisateurs
                const product = await Product.findById(productId);
                if (!product) return console.log("Produit introuvable:", productId);

                const senderUser = await User.findById(senderId);
                if (!senderUser) return console.log("Sender introuvable:", senderId);

                const receiverUser = await User.findById(receiverId);
                if (!receiverUser) return console.log("Receiver introuvable:", receiverId);

                if (!(product.owner.toString() === senderId || product.owner.toString() === receiverId)) {
                    console.log("Ni l'expéditeur ni le destinataire n'est le propriétaire du produit:", productId);
                    return;
                }

                // 3) Chercher ou créer conversation
                let conversation = await Conversation.findOne({
                    product: productId,
                    $or: [
                        { owner: senderId, client: receiverId },
                        { owner: receiverId, client: senderId }
                    ]
                });

                if (!conversation) {
                    conversation = await Conversation.create({
                        product: productId,
                        owner: receiverId,
                        client: senderId,
                        conversation: []
                    });
                }

                // 4) Déterminer rôle sender
                let senderRole = null;
                if (conversation.owner.toString() === senderId) {
                    senderRole = "owner";
                } else if (conversation.client.toString() === senderId) {
                    senderRole = "client";
                } else {
                    console.warn("SenderId ne correspond pas à la conversation");
                    return;
                }

                // 5) Créer le message
                const message = await Message.create({
                    sender: senderRole,
                    content: type === 'text' ? content : '',
                    type: type || 'text',
                    url: type !== 'text' ? url : ''
                });

                // 6) Ajouter à la conversation
                conversation.conversation.push(message._id);
                await conversation.save();

                // 7) Notifier receiver
                const socketsReceiver = userSockets.get(receiverId);
                if (socketsReceiver) {
                    socketsReceiver.forEach(sockId => {
                        io.to(sockId).emit("newMessage", {
                            conversationId: conversation._id,
                            productId: conversation.product,
                            owner: conversation.owner,
                            client: conversation.client,
                            message
                        });
                    });
                }

                // 8) Notifier sender
                const socketsSender = userSockets.get(senderId);
                if (socketsSender) {
                    socketsSender.forEach(sockId => {
                        io.to(sockId).emit("newMessage", {
                            conversationId: conversation._id,
                            productId: conversation.product,
                            owner: conversation.owner,
                            client: conversation.client,
                            message
                        });
                    });
                }

            } catch (err) {
                console.error("Erreur sendMessage:", err.message);
            }
        });

        socket.on("editMessage", async ({ messageId, userId, newContent }) => {
            try {
                if (!messageId || !userId || !newContent) {
                    return; // Données incomplètes
                }

                // Récupérer le message
                const message = await Message.findById(messageId);
                if (!message) {
                    console.log("Message introuvable:", messageId);
                    return;
                }
                if (message.type !== 'text') {
                    console.log("Modification refusée, le message n'est pas de type texte");
                    return;
                }

                // Vérifier si l'utilisateur est bien l'auteur du message
                const conversation = await Conversation.findOne({ conversation: messageId })
                    .populate("owner client");

                if (!conversation) {
                    console.log("Conversation introuvable pour le message:", messageId);
                    return;
                }

                const senderMongoId =
                    message.sender === "owner"
                        ? conversation.owner._id.toString()
                        : conversation.client._id.toString();

                if (senderMongoId !== userId) {
                    console.log("Modification refusée, utilisateur non propriétaire du message");
                    return;
                }

                // Mettre à jour le contenu
                message.content = newContent;
                message.updatedAt = new Date(); // utile pour savoir que le message est modifié
                await message.save();

                // Notifier le receiver et le sender
                const participants = [
                    conversation.owner._id.toString(),
                    conversation.client._id.toString()
                ];

                participants.forEach(uid => {
                    const sockets = userSockets.get(uid);
                    if (sockets) {
                        sockets.forEach(sockId => {
                            io.to(sockId).emit("messageUpdated", {
                                conversationId: conversation._id,
                                messageId: message._id,
                                newContent: message.content,
                                updatedAt: message.updatedAt
                            });
                        });
                    }
                });

            } catch (err) {
                console.error("Erreur editMessage:", err.message);
            }
        });

        socket.on("deleteMessage", async ({ messageId, userId }) => {
            try {
                if (!messageId || !userId) {
                    return; // Données manquantes
                }

                // Récupérer le message
                const message = await Message.findById(messageId);
                if (!message) {
                    console.log("Message introuvable:", messageId);
                    return;
                }


                // Trouver la conversation liée
                const conversation = await Conversation.findOne({ conversation: messageId })
                    .populate("owner client");

                if (!conversation) {
                    console.log("Conversation introuvable pour le message:", messageId);
                    return;
                }

                // Vérifier si c'est bien l'auteur du message
                const senderMongoId =
                    message.sender === "owner"
                        ? conversation.owner._id.toString()
                        : conversation.client._id.toString();

                if (senderMongoId !== userId) {
                    console.log("Suppression refusée, utilisateur non propriétaire du message");
                    return;
                }

                // Supprimer le message
                await Message.findByIdAndDelete(messageId);

                if (message.type === 'image') {
                    // Supprimer l'image associée
                    const imagePath = path.join(__dirname, '../public', message.url);
                    fs.unlink(imagePath, (err) => {
                        if (err) {
                            console.error("Erreur lors de la suppression de l'image:", err.message);
                        } else {
                            console.log("Image supprimée avec succès:", imagePath);
                        }
                    });
                }

                // Notifier les deux participants
                const participants = [
                    conversation.owner._id.toString(),
                    conversation.client._id.toString()
                ];

                participants.forEach(uid => {
                    const sockets = userSockets.get(uid);
                    if (sockets) {
                        sockets.forEach(sockId => {
                            io.to(sockId).emit("messageDeleted", {
                                messageId: messageId,
                                conversationId: conversation._id
                            });
                        });
                    }
                });

            } catch (err) {
                console.error("Erreur deleteMessage:", err.message);
            }
        });

        socket.on("markAsRead", async ({ messageId, receiverId }) => {
            try {
                if (!messageId || !receiverId) return;

                const message = await Message.findById(messageId);
                if (!message) return;

                const conversation = await Conversation.findOne({ conversation: messageId });
                if (!conversation) return;

                // Identifier qui est censé être le receiver
                let expectedReceiverId;
                if (message.sender === "owner") {
                    expectedReceiverId = conversation.client.toString();
                } else {
                    expectedReceiverId = conversation.owner.toString();
                }

                // Vérifier que le receiverId transmis est bien celui attendu
                if (receiverId !== expectedReceiverId) {
                    console.warn("Tentative de marquer un message lu par quelqu’un d’autre !");
                    return;
                }

                // Marquer comme lu
                message.read = true;
                await message.save();

                // Notifier toutes les instances de l'expéditeur
                const socketsSender = userSockets.get(
                    message.sender === "owner"
                        ? conversation.owner.toString()
                        : conversation.client.toString()
                );
                if (socketsSender) {
                    socketsSender.forEach(sockId => {
                        io.to(sockId).emit("messageRead", {
                            messageId: message._id,
                            conversationId: conversation._id
                        });
                    });
                }

            } catch (err) {
                console.error("Erreur markAsRead:", err.message);
            }
        });

        socket.on("disconnect", async () => {
            console.log(`❌ Déconnecté: ${socket.userId} (${socket.id})`);

            const sockets = userSockets.get(socket.userId);
            if (sockets) {
                sockets.delete(socket.id);

                if (sockets.size === 0) {
                    userSockets.delete(socket.userId);

                    // dernière instance déconnectée → set isConnected=false + lastConnection=now
                    try {
                        const user = await User.findByIdAndUpdate(
                            socket.userId,
                            { isConnected: false, lastConnection: new Date() },
                            { new: true }
                        );
                        if (user) {
                            io.emit("userDisConnected", user);
                        }
                        // console.log(`🔻 ${socket.userId} est hors ligne`);
                    } catch (err) {
                        console.error("Erreur maj déconnexion:", err);
                    }
                }
            }
            console.log(userSockets);
        });
    });
};
