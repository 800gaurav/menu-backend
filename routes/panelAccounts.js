const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const PanelAccount = require('../models/PanelAccount');
const StaffMember = require('../models/StaffMember');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize(['restaurantadmin']));

// GET /api/panel-accounts - List all panel login accounts + staff members for assignment
router.get('/', async (req, res) => {
  try {
    const [accounts, staff] = await Promise.all([
      PanelAccount.find({ restaurantId: req.user.restaurantId })
        .select('-password')
        .populate('staffId', 'name role phone isActive')
        .sort({ createdAt: -1 }),
      StaffMember.find({ restaurantId: req.user.restaurantId, isActive: { $ne: false } })
        .select('name role phone')
        .sort({ name: 1 }),
    ]);
    res.json({ accounts, staff });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/panel-accounts - Create a new panel login account
router.post('/', async (req, res) => {
  try {
    const { staffId, staffName, panelRole, loginId, password, permissions } = req.body || {};

    if (!['waiter', 'kitchen', 'counter'].includes(panelRole)) {
      return res.status(400).json({ message: 'Valid panel role (waiter, kitchen, counter) is required.' });
    }
    if (!loginId || !loginId.trim()) {
      return res.status(400).json({ message: 'Login ID is required.' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ message: 'Password must be at least 4 characters.' });
    }

    const normalizedLoginId = loginId.trim().toLowerCase();
    const existing = await PanelAccount.findOne({
      restaurantId: req.user.restaurantId,
      loginId: normalizedLoginId,
    });
    if (existing) {
      return res.status(400).json({ message: 'This Login ID is already in use. Choose another ID.' });
    }

    let resolvedName = (staffName || '').trim();
    let resolvedStaffId = null;
    if (staffId) {
      const staffMember = await StaffMember.findOne({
        _id: staffId,
        restaurantId: req.user.restaurantId,
      });
      if (staffMember) {
        resolvedStaffId = staffMember._id;
        if (!resolvedName) resolvedName = staffMember.name;
      }
    }
    if (!resolvedName) {
      return res.status(400).json({ message: 'Staff name or staff assignment is required.' });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);

    const account = new PanelAccount({
      restaurantId: req.user.restaurantId,
      staffId: resolvedStaffId,
      staffName: resolvedName,
      panelRole,
      loginId: normalizedLoginId,
      password: hashedPassword,
      permissions: permissions || undefined,
    });

    await account.save();
    const populated = await PanelAccount.findById(account._id)
      .select('-password')
      .populate('staffId', 'name role phone isActive');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// PUT /api/panel-accounts/:id - Update panel account, password, or permissions
router.put('/:id', async (req, res) => {
  try {
    const account = await PanelAccount.findOne({
      _id: req.params.id,
      restaurantId: req.user.restaurantId,
    });
    if (!account) {
      return res.status(404).json({ message: 'Panel account not found.' });
    }

    const { staffId, staffName, panelRole, loginId, password, isActive, permissions } = req.body || {};

    if (panelRole && ['waiter', 'kitchen', 'counter'].includes(panelRole)) {
      account.panelRole = panelRole;
    }

    if (loginId !== undefined && loginId.trim()) {
      const normalizedLoginId = loginId.trim().toLowerCase();
      const dup = await PanelAccount.findOne({
        restaurantId: req.user.restaurantId,
        loginId: normalizedLoginId,
        _id: { $ne: account._id },
      });
      if (dup) {
        return res.status(400).json({ message: 'This Login ID is already in use by another account.' });
      }
      account.loginId = normalizedLoginId;
    }

    if (staffId !== undefined) {
      if (staffId) {
        const staffMember = await StaffMember.findOne({
          _id: staffId,
          restaurantId: req.user.restaurantId,
        });
        if (staffMember) {
          account.staffId = staffMember._id;
          account.staffName = (staffName && staffName.trim()) || staffMember.name;
        }
      } else {
        account.staffId = null;
      }
    }
    if (staffName !== undefined && staffName.trim()) {
      account.staffName = staffName.trim();
    }

    if (password && String(password).trim()) {
      if (String(password).length < 4) {
        return res.status(400).json({ message: 'Password must be at least 4 characters.' });
      }
      account.password = await bcrypt.hash(String(password), 10);
    }

    if (isActive !== undefined) {
      account.isActive = Boolean(isActive);
    }

    if (permissions && typeof permissions === 'object') {
      account.permissions = {
        ...(account.permissions ? account.permissions.toObject?.() || account.permissions : {}),
        ...permissions,
      };
    }

    await account.save();
    const populated = await PanelAccount.findById(account._id)
      .select('-password')
      .populate('staffId', 'name role phone isActive');
    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// DELETE /api/panel-accounts/:id - Delete panel login account
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await PanelAccount.findOneAndDelete({
      _id: req.params.id,
      restaurantId: req.user.restaurantId,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Panel account not found.' });
    }
    res.json({ message: 'Panel account removed.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
