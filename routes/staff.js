const express = require('express');
const router = express.Router();
const StaffMember = require('../models/StaffMember');
const StaffLeave = require('../models/StaffLeave');
const { authenticate, authorize, authorizePermission } = require('../middleware/auth');

router.use(authenticate, authorize(['restaurantadmin', 'counter']));

// GET /api/staff - List all staff members and scheduled leaves
router.get('/', authorizePermission('staffView'), async (req, res) => {
  try {
    const [staff, leaves] = await Promise.all([
      StaffMember.find({ restaurantId: req.user.restaurantId }).sort({ createdAt: 1 }),
      StaffLeave.find({ restaurantId: req.user.restaurantId, status: 'Scheduled' }).sort({ fromDate: 1 })
    ]);
    res.json({ staff, leaves });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/staff - Add new staff member
router.post('/', authorizePermission('staffAdd'), async (req, res) => {
  try {
    const {
      name, phone, role, dept, shift, shiftStart, shiftEnd,
      joiningDate, idProofLast4, aadhaarImage, selfieImage, extraIdImage,
      baseSalary, salaryPayDay, advance
    } = req.body || {};

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Staff name is required.' });
    }
    const today = new Date().toISOString().slice(0, 10);
    const sStart = shiftStart || '09:00';
    const sEnd = shiftEnd || '18:00';
    const resolvedShift = (shift && shift.trim()) ? shift.trim() : `${sStart} - ${sEnd}`;
    const initialAdv = Math.max(0, Number(advance) || 0);

    const member = new StaffMember({
      restaurantId: req.user.restaurantId,
      name: name.trim(),
      phone: (phone || '').trim(),
      role: (role || 'Floor Waiter').trim(),
      dept: ['Kitchen', 'Service', 'Counter', 'Management'].includes(dept) ? dept : 'Service',
      shift: resolvedShift,
      shiftStart: sStart,
      shiftEnd: sEnd,
      joiningDate: joiningDate || today,
      idProofLast4: (idProofLast4 || '').trim().slice(0, 4),
      aadhaarImage: aadhaarImage || '',
      selfieImage: selfieImage || '',
      extraIdImage: extraIdImage || '',
      baseSalary: Math.max(0, Number(baseSalary) || 0),
      salaryPayDay: Math.min(31, Math.max(1, Number(salaryPayDay) || 1)),
      advance: initialAdv,
      advanceHistory: initialAdv > 0 ? [{ amount: initialAdv, date: today, note: 'Initial advance' }] : [],
      attendanceByDate: { [today]: 'Present' }
    });

    await member.save();
    res.status(201).json(member);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/staff/:id - Update staff member
router.put('/:id', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const member = await StaffMember.findOne({ _id: req.params.id, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });

    const {
      name, phone, role, dept, shift, shiftStart, shiftEnd,
      joiningDate, idProofLast4, aadhaarImage, selfieImage, extraIdImage,
      baseSalary, salaryPayDay, advance, isActive
    } = req.body || {};

    if (name !== undefined && name.trim()) member.name = name.trim();
    if (phone !== undefined) member.phone = String(phone).trim();
    if (role !== undefined && role.trim()) member.role = role.trim();
    if (dept !== undefined && ['Kitchen', 'Service', 'Counter', 'Management'].includes(dept)) member.dept = dept;
    if (shiftStart !== undefined) member.shiftStart = String(shiftStart).trim();
    if (shiftEnd !== undefined) member.shiftEnd = String(shiftEnd).trim();
    if (shift !== undefined) member.shift = String(shift).trim();
    else if (shiftStart !== undefined || shiftEnd !== undefined) {
      member.shift = `${member.shiftStart || '09:00'} - ${member.shiftEnd || '18:00'}`;
    }
    if (joiningDate !== undefined) member.joiningDate = joiningDate;
    if (idProofLast4 !== undefined) member.idProofLast4 = String(idProofLast4).trim().slice(0, 4);
    if (aadhaarImage !== undefined) member.aadhaarImage = aadhaarImage;
    if (selfieImage !== undefined) member.selfieImage = selfieImage;
    if (extraIdImage !== undefined) member.extraIdImage = extraIdImage;
    if (baseSalary !== undefined) member.baseSalary = Math.max(0, Number(baseSalary) || 0);
    if (salaryPayDay !== undefined) member.salaryPayDay = Math.min(31, Math.max(1, Number(salaryPayDay) || 1));
    if (advance !== undefined) member.advance = Math.max(0, Number(advance) || 0);
    if (isActive !== undefined) member.isActive = Boolean(isActive);

    await member.save();
    res.json(member);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// DELETE /api/staff/:id - Mark staff member as inactive (preserve all history)
router.delete('/:id', authorizePermission('staffDeactivate'), async (req, res) => {
  try {
    const member = await StaffMember.findOne({ _id: req.params.id, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });
    member.isActive = false;
    await member.save();
    res.json({ message: 'Staff member marked as inactive.', staff: member });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PATCH /api/staff/:id/attendance - Mark attendance for a specific date
router.patch('/:id/attendance', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const { date, status } = req.body || {};
    const targetDate = date || new Date().toISOString().slice(0, 10);
    if (!['Present', 'Half Day', 'Leave'].includes(status)) {
      return res.status(400).json({ message: 'Invalid attendance status.' });
    }
    const member = await StaffMember.findOne({ _id: req.params.id, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });

    member.attendanceByDate.set(targetDate, status);
    await member.save();
    res.json(member);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/staff/:id/advance - Record an advance payment to staff
router.post('/:id/advance', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Enter a valid advance amount greater than 0.' });
    }
    const date = req.body?.date || new Date().toISOString().slice(0, 10);
    const note = (req.body?.note || '').trim();

    const member = await StaffMember.findOne({ _id: req.params.id, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });

    member.advance = (Number(member.advance) || 0) + amount;
    member.advanceHistory.unshift({ amount, date, note: note || 'Salary advance' });
    await member.save();
    res.json(member);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/staff/:id/pay-salary - Mark salary paid for a month (YYYY-MM)
router.post('/:id/pay-salary', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const monthKey = req.body?.month || new Date().toISOString().slice(0, 7);
    const member = await StaffMember.findOne({ _id: req.params.id, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });

    const base = Number(member.baseSalary) || 0;
    const adv = Number(member.advance) || 0;
    const netPaid = Math.max(0, base - adv);

    if (!member.salaryPaidMonths.includes(monthKey)) {
      member.salaryPaidMonths.push(monthKey);
      member.salaryHistory.unshift({
        month: monthKey,
        baseSalary: base,
        advanceDeducted: adv,
        netPaid,
        paidAt: new Date()
      });
    }
    member.advance = 0; // Reset advance once settled for this month
    await member.save();
    res.json(member);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/staff/leaves - Schedule a staff leave
router.post('/leaves', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const { staffId, fromDate, toDate, type, reason } = req.body || {};
    if (!staffId || !fromDate || !toDate) {
      return res.status(400).json({ message: 'Staff member and leave dates are required.' });
    }
    const member = await StaffMember.findOne({ _id: staffId, restaurantId: req.user.restaurantId });
    if (!member) return res.status(404).json({ message: 'Staff member not found.' });

    const leave = new StaffLeave({
      restaurantId: req.user.restaurantId,
      staffId: member._id,
      staffName: member.name,
      role: member.role,
      fromDate,
      toDate,
      type: ['Paid Leave', 'Sick Leave', 'Unpaid Leave'].includes(type) ? type : 'Paid Leave',
      reason: (reason || 'Scheduled off').trim()
    });
    await leave.save();

    const today = new Date().toISOString().slice(0, 10);
    if (fromDate <= today && today <= toDate) {
      member.attendanceByDate.set(today, 'Leave');
      await member.save();
    }

    res.status(201).json({ leave, staffMember: member });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// DELETE /api/staff/leaves/:leaveId - Cancel a scheduled leave
router.delete('/leaves/:leaveId', authorizePermission('staffEdit'), async (req, res) => {
  try {
    const deleted = await StaffLeave.findOneAndDelete({ _id: req.params.leaveId, restaurantId: req.user.restaurantId });
    if (!deleted) return res.status(404).json({ message: 'Leave record not found.' });
    res.json({ message: 'Scheduled leave cancelled.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
