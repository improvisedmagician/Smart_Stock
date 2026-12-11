import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const rawJwtSecret = process.env.JWT_SECRET;

if (!rawJwtSecret && NODE_ENV !== 'test') {
  throw new Error('JWT_SECRET environment variable is required');
}

const JWT_SECRET =
  rawJwtSecret || 'test_jwt_secret_key_for_unit_tests_only_do_not_use_in_production_64';

const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  crypto.createHash('sha256').update(`refresh:${JWT_SECRET}`).digest('hex');

const vercelDefaultUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : '';

const FRONTEND_URL = process.env.FRONTEND_URL || vercelDefaultUrl || 'http://localhost:5173';
const rawCorsOrigins = (process.env.CORS_ORIGINS || FRONTEND_URL)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const vercelAutoOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : ''
].filter(Boolean);

const CORS_ORIGINS = Array.from(new Set([...rawCorsOrigins, ...vercelAutoOrigins]));

const parsedPort = parseInt(process.env.PORT || process.env.BACKEND_PORT || '3001', 10);
const parsedPgPort = parseInt(process.env.POSTGRES_PORT || '5432', 10);

export const env = {
  NODE_ENV,
  PORT: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001,
  POSTGRES_USER: process.env.POSTGRES_USER || 'postgres',
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || '',
  POSTGRES_HOST: process.env.POSTGRES_HOST || 'localhost',
  POSTGRES_PORT: Number.isFinite(parsedPgPort) && parsedPgPort > 0 ? parsedPgPort : 5432,
  POSTGRES_DB: process.env.POSTGRES_DB || 'smartstock',
  POSTGRES_SSL: process.env.POSTGRES_SSL === 'true',
  POSTGRES_SSL_REJECT_UNAUTHORIZED: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED === 'true',
  RABBITMQ_URL: process.env.RABBITMQ_URL || 'amqp://localhost',
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  FRONTEND_URL,
  CORS_ORIGINS,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || `${FRONTEND_URL}/oauth/callback`
};
