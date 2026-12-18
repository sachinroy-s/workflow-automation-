const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const correlationIdMiddleware = require('./middleware/correlationId');
const { sanitizeInputMiddleware } = require('./middleware/sanitizeInput');
const errorHandler = require('./middleware/errorHandler');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const workflowRoutes = require('./routes/workflow.routes');
const nodeRoutes = require('./routes/node.routes');
const executionRoutes = require('./routes/execution.routes');
const webhookRoutes = require('./routes/webhook.routes');
const credentialRoutes = require('./routes/credential.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const templateRoutes = require('./routes/template.routes');
const adminRoutes = require('./routes/admin.routes');
const webhookController = require('./controllers/webhook.controller');
const AppError = require('./utils/AppError');

const app = express();

// Trust proxy when behind reverse proxy / Docker
app.set('trust proxy', 1);

// Security & request metadata
app.use(correlationIdMiddleware);
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
    exposedHeaders: ['x-correlation-id'],
  })
);

// Global rate limiter
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests, please try again later.',
      details: null,
    },
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(sanitizeInputMiddleware);

// Health & Readiness routes
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/nodes', nodeRoutes);
app.use('/api/executions', executionRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/credentials', credentialRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/admin', adminRoutes);

// Public webhook ingestion endpoints (rate-limited, test & production)
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'WEBHOOK_RATE_LIMIT',
    message: 'Too many webhook requests, please slow down.',
    details: null,
  },
});
app.all('/api/hooks/test/:token', webhookLimiter, webhookController.handleTestWebhook);
app.all('/api/hooks/prod/:token', webhookLimiter, webhookController.handleProdWebhook);

// 404 handler for unknown routes
app.use((req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
});

// Central error middleware
app.use(errorHandler);

module.exports = app;
