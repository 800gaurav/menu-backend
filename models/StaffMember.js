const mongoose = require('mongoose');

const StaffMemberSchema = new mongoose.Schema({
  restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, default: '', trim: true },
  role: { type: String, required: true, default: 'Floor Waiter' },
  dept: {
    type: String,
    enum: ['Kitchen', 'Service', 'Counter', 'Management'],
    default: 'Service'
  },
  shift: { type: String, default: '09:00 - 18:00' },
  shiftStart: { type: String, default: '09:00' },
  shiftEnd: { type: String, default: '18:00' },
  joiningDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  idProofLast4: { type: String, default: '', trim: true },
  aadhaarImage: { type: String, default: '' },
  selfieImage: { type: String, default: '' },
  extraIdImage: { type: String, default: '' },
  baseSalary: { type: Number, required: true, default: 0, min: 0 },
  salaryPayDay: { type: Number, default: 1, min: 1, max: 31 },
  advance: { type: Number, default: 0, min: 0 },
  advanceHistory: [{
    amount: { type: Number, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    note: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
  }],
  salaryHistory: [{
    month: { type: String, required: true }, // YYYY-MM
    baseSalary: { type: Number, default: 0 },
    advanceDeducted: { type: Number, default: 0 },
    netPaid: { type: Number, required: true },
    paidAt: { type: Date, default: Date.now }
  }],
  // Map of 'YYYY-MM-DD' -> 'Present' | 'Half Day' | 'Leave'
  attendanceByDate: {
    type: Map,
    of: String,
    default: {}
  },
  // Array of 'YYYY-MM' strings for months whose salary has been settled
  salaryPaidMonths: {
    type: [String],
    default: []
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('StaffMember', StaffMemberSchema);
