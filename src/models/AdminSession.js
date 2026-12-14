const mongoose = require('mongoose');

const adminSessionSchema = new mongoose.Schema(
  {
    userId: { type: Number, required: true, unique: true },
    isAuthenticated: { type: Boolean, default: false },
    state: { type: String, default: 'idle' },
    draftData: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AdminSession', adminSessionSchema);
