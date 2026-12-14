const mongoose = require('mongoose');

const channelPostSchema = new mongoose.Schema(
  {
    chatId: { type: String, required: true, index: true },
    chatTitle: { type: String, default: '' },
    messageId: { type: Number, required: true },
    text: { type: String, required: true },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigPlan',
      default: null,
    },
    postedBy: { type: Number, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ChannelPost', channelPostSchema);
