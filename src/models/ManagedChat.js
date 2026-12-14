const mongoose = require('mongoose');

const managedChatSchema = new mongoose.Schema(
  {
    chatId: { type: String, required: true, unique: true },
    title: { type: String, default: 'بدون عنوان' },
    username: { type: String, default: '' },
    type: {
      type: String,
      enum: ['channel', 'group', 'supergroup'],
      required: true,
    },
    isAdmin: { type: Boolean, default: false },
    canPostMessages: { type: Boolean, default: false },
    canEditMessages: { type: Boolean, default: false },
    canDeleteMessages: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ManagedChat', managedChatSchema);
