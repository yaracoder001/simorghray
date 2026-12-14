const mongoose = require('mongoose');

const userSessionSchema = new mongoose.Schema(
  {
    userId: { type: Number, required: true, unique: true },
    state: { type: String, default: 'idle' },
    draftData: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('UserSession', userSessionSchema);
