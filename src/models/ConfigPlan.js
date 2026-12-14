const mongoose = require('mongoose');

const configPlanSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    emoji: { type: String, default: '⚡', trim: true },
    isUnlimited: { type: Boolean, default: false },
    pricePerGbUnder10: { type: Number, default: 0, min: 0 },
    pricePerGbOver10: { type: Number, default: 0, min: 0 },
    fixedPrice: { type: Number, default: 0, min: 0 },
    description: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ConfigPlan', configPlanSchema);
