const express = require('express');
const router = express.Router();
const Expense = require('../models/Expense');
const { authenticate, authorize, authorizePermission } = require('../middleware/auth');

router.use(authenticate, authorize(['restaurantadmin', 'counter']));

// GET /api/expenses - List expenses with optional filters + summary
router.get('/', authorizePermission('expensesView'), async (req, res) => {
  try {
    const { month, category, search } = req.query;
    const query = { restaurantId: req.user.restaurantId };

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      query.date = { $regex: `^${month}` };
    }
    if (category && category !== 'All') {
      query.category = category;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ title: regex }, { paidTo: regex }, { note: regex }];
    }

    const expenses = await Expense.find(query).sort({ date: -1, createdAt: -1 });

    // Compute overall today & current month summary for this restaurant
    const allForSummary = await Expense.find({ restaurantId: req.user.restaurantId })
      .select('amount date')
      .lean();
    const todayKey = new Date().toISOString().slice(0, 10);
    const monthKey = todayKey.slice(0, 7);

    let todayAmount = 0;
    let monthAmount = 0;
    let totalAmount = 0;

    allForSummary.forEach((exp) => {
      const amt = Number(exp.amount || 0);
      totalAmount += amt;
      if (exp.date === todayKey) todayAmount += amt;
      if (exp.date && exp.date.startsWith(monthKey)) monthAmount += amt;
    });

    res.json({
      expenses,
      summary: {
        todayAmount,
        monthAmount,
        totalAmount,
        count: expenses.length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/expenses - Add a new expense
router.post('/', authorizePermission('expensesAdd'), async (req, res) => {
  try {
    const { title, category, amount, date, paymentMode, paidTo, note, receiptImage } =
      req.body || {};

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Expense title is required.' });
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ message: 'Enter a valid expense amount greater than 0.' });
    }

    const expense = new Expense({
      restaurantId: req.user.restaurantId,
      title: title.trim(),
      category: (category || 'Kitchen / Raw Material').trim(),
      amount: numAmount,
      date: date || new Date().toISOString().slice(0, 10),
      paymentMode: (paymentMode || 'Cash').trim(),
      paidTo: (paidTo || '').trim(),
      note: (note || '').trim(),
      receiptImage: receiptImage || '',
    });

    await expense.save();
    res.status(201).json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/expenses/:id - Update an expense
router.put('/:id', authorizePermission('expensesAdd'), async (req, res) => {
  try {
    const expense = await Expense.findOne({
      _id: req.params.id,
      restaurantId: req.user.restaurantId,
    });
    if (!expense) return res.status(404).json({ message: 'Expense not found.' });

    const { title, category, amount, date, paymentMode, paidTo, note, receiptImage } =
      req.body || {};

    if (title !== undefined && title.trim()) expense.title = title.trim();
    if (category !== undefined) expense.category = String(category).trim();
    if (amount !== undefined) {
      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        return res.status(400).json({ message: 'Enter a valid expense amount greater than 0.' });
      }
      expense.amount = numAmount;
    }
    if (date !== undefined) expense.date = date;
    if (paymentMode !== undefined) expense.paymentMode = String(paymentMode).trim();
    if (paidTo !== undefined) expense.paidTo = String(paidTo).trim();
    if (note !== undefined) expense.note = String(note).trim();
    if (receiptImage !== undefined) expense.receiptImage = receiptImage;

    await expense.save();
    res.json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// DELETE /api/expenses/:id - Delete an expense
router.delete('/:id', authorizePermission('expensesDelete'), async (req, res) => {
  try {
    const deleted = await Expense.findOneAndDelete({
      _id: req.params.id,
      restaurantId: req.user.restaurantId,
    });
    if (!deleted) return res.status(404).json({ message: 'Expense not found.' });
    res.json({ message: 'Expense deleted.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
