const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    orderCode: { type: String, required: true, unique: true },
    userId: { type: Number, required: true, index: true },
    username: { type: String, default: '' },
    fullName: { type: String, default: '' },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigPlan',
      required: true,
    },
    planTitle: { type: String, required: true },
    volumeTier: {
      type: String,
      enum: ['under_10', 'over_10', 'unlimited'],
      default: 'under_10',
    },
    requestedGb: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    receiptFileId: { type: String, default: '' },
    status: {
      type: String,
      enum: ['awaiting_receipt', 'pending_review', 'approved', 'rejected'],
      default: 'awaiting_receipt',
    },
    deliveredConfig: { type: String, default: '' },
    reviewedBy: { type: Number, default: null },
    rejectReason: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
