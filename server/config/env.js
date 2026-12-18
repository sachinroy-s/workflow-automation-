const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

// Load root .env if present, then server/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MONGO_URI: z.string().default('mongodb://localhost:27017/flowai'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(16).default('dev-jwt-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  ENCRYPTION_KEY: z
    .string()
    .length(64)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  AI_PROVIDER: z.enum(['openai', 'anthropic', 'gemini', 'mock']).default('mock'),
  AI_MOCK_MODE: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  NODE_EXECUTION_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  WORKFLOW_MAX_EXECUTION_MS: z.coerce.number().int().positive().default(300000),
  MAX_RUNS_PER_DAY: z.coerce.number().int().positive().default(500),
  MAX_AI_CALLS_PER_DAY: z.coerce.number().int().positive().default(100),
  EXECUTION_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = parsed.data;
