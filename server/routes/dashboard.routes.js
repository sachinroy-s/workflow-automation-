const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.get('/stats', authenticate, dashboardController.getDashboardStats);

module.exports = router;
