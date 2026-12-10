const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const SuperAdmin = require('../models/SuperAdmin');
const RestaurantAdmin = require('../models/RestaurantAdmin');
const Restaurant = require('../models/Restaurant');
const Waiter = require('../models/Waiter');
const PanelAccount = require('../models/PanelAccount');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

// POST /api/auth/superadmin/login
router.post('/superadmin/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    // Find super admin by username or email
    const admin = await SuperAdmin.findOne({ 
      $or: [{ username: email }, { email: email }] 
    });
    
    if (!admin) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: admin._id, username: admin.username, role: 'superadmin' },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({ token, username: admin.username, role: 'superadmin' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/auth/restaurant/login
router.post('/restaurant/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const admin = await RestaurantAdmin.findOne({ username });
    if (!admin) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const restaurant = await Restaurant.findById(admin.restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    if (!restaurant.isActive) {
      return res.status(403).json({ message: 'This restaurant account is suspended.' });
    }

    const token = jwt.sign(
      { 
        id: admin._id, 
        username: admin.username, 
        role: 'restaurantadmin', 
        restaurantId: admin.restaurantId 
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({ 
      token, 
      username: admin.username, 
      role: 'restaurantadmin', 
      restaurantId: admin.restaurantId,
      isOnboarded: admin.isOnboarded,
      restaurantSlug: restaurant.slug
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/auth/pin-login
router.post('/pin-login', async (req, res) => {
  const { slug, role, pin } = req.body;
  try {
    if (!['kitchen', 'counter', 'waiter'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role for PIN login' });
    }
    const restaurant = await Restaurant.findOne({ slug });
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }
    if (!restaurant.isActive) {
      return res.status(403).json({ message: 'This restaurant account is suspended.' });
    }

    if (role === 'kitchen' && restaurant.features && restaurant.features.kitchenPanel === false) {
      return res.status(403).json({ message: 'Kitchen Display Panel (KDS) is not included in this restaurant subscription plan.' });
    }
    if (role === 'waiter' && restaurant.features && restaurant.features.waiterPanel === false) {
      return res.status(403).json({ message: 'Waiter Panel is not included in this restaurant subscription plan.' });
    }
    if (role === 'counter' && restaurant.features && restaurant.features.counterPanel === false) {
      return res.status(403).json({ message: 'Counter / Billing Panel is not included in this restaurant subscription plan.' });
    }

    // Waiters check individual waiter accounts
    if (role === 'waiter') {
      const waiter = await Waiter.findOne({ restaurantId: restaurant._id, pin, isActive: true });
      if (!waiter) {
        return res.status(401).json({ message: 'Invalid Waiter PIN' });
      }

      const token = jwt.sign(
        { 
          role: 'waiter', 
          id: waiter._id,
          restaurantId: restaurant._id,
          restaurantSlug: restaurant.slug,
          waiterName: waiter.name
        },
        JWT_SECRET,
        { expiresIn: '30d' }
      );

      return res.json({ 
        token, 
        role, 
        restaurantId: restaurant._id,
        restaurantSlug: restaurant.slug,
        waiterName: waiter.name,
        waiterId: waiter._id
      });
    }
    
    // Check if the pin matches KDS or Counter configured pins
    const configuredPin = restaurant.pins ? restaurant.pins[role] : null;
    const defaultPins = { kitchen: '1111', counter: '2222' };
    const targetPin = configuredPin || defaultPins[role];

    if (pin !== targetPin) {
      return res.status(401).json({ message: 'Invalid PIN' });
    }

    const token = jwt.sign(
      { 
        role: role, 
        restaurantId: restaurant._id,
        restaurantSlug: restaurant.slug
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({ 
      token, 
      role, 
      restaurantId: restaurant._id,
      restaurantSlug: restaurant.slug
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /api/auth/panel-login - Login ID + Password login for Waiter, Kitchen & Counter panels
router.post('/panel-login', async (req, res) => {
  const { slug, role, loginId, password } = req.body || {};
  try {
    if (!['kitchen', 'counter', 'waiter'].includes(role)) {
      return res.status(400).json({ message: 'Invalid panel role.' });
    }
    if (!loginId || !String(loginId).trim() || !password) {
      return res.status(400).json({ message: 'Login ID and Password are required.' });
    }

    const restaurant = await Restaurant.findOne({ slug });
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found.' });
    }
    if (!restaurant.isActive) {
      return res.status(403).json({ message: 'This restaurant account is suspended.' });
    }

    if (role === 'kitchen' && restaurant.features && restaurant.features.kitchenPanel === false) {
      return res.status(403).json({ message: 'Kitchen Display Panel (KDS) is not included in this restaurant subscription plan.' });
    }
    if (role === 'waiter' && restaurant.features && restaurant.features.waiterPanel === false) {
      return res.status(403).json({ message: 'Waiter Panel is not included in this restaurant subscription plan.' });
    }
    if (role === 'counter' && restaurant.features && restaurant.features.counterPanel === false) {
      return res.status(403).json({ message: 'Counter / Billing Panel is not included in this restaurant subscription plan.' });
    }

    const normalizedLoginId = String(loginId).trim().toLowerCase();
    const account = await PanelAccount.findOne({
      restaurantId: restaurant._id,
      panelRole: role,
      loginId: normalizedLoginId,
    });

    if (!account) {
      return res.status(401).json({ message: 'Invalid Login ID or Password.' });
    }
    if (!account.isActive) {
      return res.status(403).json({ message: 'This staff login account has been disabled by Admin.' });
    }

    const isMatch = await bcrypt.compare(String(password), account.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid Login ID or Password.' });
    }

    const permissions = account.permissions?.toObject ? account.permissions.toObject() : (account.permissions || {});

    const tokenPayload = {
      role,
      id: account._id,
      panelAccountId: account._id,
      staffId: account.staffId || null,
      staffName: account.staffName,
      loginId: account.loginId,
      restaurantId: restaurant._id,
      restaurantSlug: restaurant.slug,
      permissions,
      ...(role === 'waiter' ? { waiterName: account.staffName } : {}),
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '30d' });

    res.json({
      token,
      role,
      restaurantId: restaurant._id,
      restaurantSlug: restaurant.slug,
      staffName: account.staffName,
      staffId: account.staffId,
      loginId: account.loginId,
      permissions,
      ...(role === 'waiter' ? { waiterName: account.staffName, waiterId: account._id } : {}),
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// GET /api/auth/panel-me - Fetch latest live permissions for logged-in panel user
router.get('/panel-me', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'restaurantadmin' || req.user.role === 'superadmin') {
      return res.json({ role: req.user.role, isAdmin: true, permissions: null });
    }
    if (!req.user.panelAccountId) {
      return res.json({
        role: req.user.role,
        staffName: req.user.staffName || req.user.waiterName || '',
        permissions: req.user.permissions || null,
      });
    }
    const account = await PanelAccount.findById(req.user.panelAccountId).select('-password');
    if (!account || !account.isActive) {
      return res.status(403).json({ message: 'Account disabled or removed.' });
    }
    res.json({
      role: account.panelRole,
      staffName: account.staffName,
      staffId: account.staffId,
      loginId: account.loginId,
      permissions: account.permissions,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
