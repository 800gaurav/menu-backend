const mongoose = require('mongoose');

const PanelAccountSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StaffMember',
      default: null,
    },
    staffName: {
      type: String,
      required: true,
      trim: true,
    },
    panelRole: {
      type: String,
      enum: ['waiter', 'kitchen', 'counter'],
      required: true,
    },
    loginId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    permissions: {
      // Counter Core Tabs
      counterOverview: { type: Boolean, default: true },
      counterTablesBilling: { type: Boolean, default: true },
      counterPendingBills: { type: Boolean, default: true },
      counterHistory: { type: Boolean, default: true },
      counterLiveKot: { type: Boolean, default: true },
      // Menu Permissions
      menuView: { type: Boolean, default: true },
      menuAdd: { type: Boolean, default: false },
      menuEdit: { type: Boolean, default: false },
      menuDelete: { type: Boolean, default: false },
      // Staff & Payroll Permissions
      staffView: { type: Boolean, default: false },
      staffAdd: { type: Boolean, default: false },
      staffEdit: { type: Boolean, default: false },
      staffDeactivate: { type: Boolean, default: false },
      // Expenses Permissions
      expensesView: { type: Boolean, default: false },
      expensesAdd: { type: Boolean, default: false },
      expensesDelete: { type: Boolean, default: false },
      // Customer Directory (CRM)
      crmView: { type: Boolean, default: false },
      // Tables & QR Codes
      tablesQrView: { type: Boolean, default: false },
      tablesQrManage: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

PanelAccountSchema.index({ restaurantId: 1, loginId: 1 }, { unique: true });

module.exports = mongoose.model('PanelAccount', PanelAccountSchema);
