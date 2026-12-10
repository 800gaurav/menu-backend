const mongoose = require('mongoose');

const StaffLeaveSchema = new mongoose.Schema({
  restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'StaffMember', required: true },
  staffName: { type: String, required: true },
  role: { type: String, default: '' },
  fromDate: { type: String, required: true }, // YYYY-MM-DD
  toDate: { type: String, required: true },   // YYYY-MM-DD
  type: {
    type: String,
    enum: ['Paid Leave', 'Sick Leave', 'Unpaid Leave'],
    default: 'Paid Leave'
  },
  reason: { type: String, default: '' },
  status: {
    type: String,
    enum: ['Scheduled', 'Cancelled'],
    default: 'Scheduled'
  }
}, { timestamps: true });

module.exports = mongoose.model('StaffLeave', StaffLeaveSchema);
