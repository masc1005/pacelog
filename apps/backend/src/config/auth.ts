import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { MongoClient } from 'mongodb';
import { env, getAllowedOrigins } from './env.js';

const client = new MongoClient(env.MONGODB_URI);
const db = client.db();

const trustedOrigins =
  env.NODE_ENV === 'production' || env.NODE_ENV === 'staging'
    ? getAllowedOrigins()
    : [...getAllowedOrigins(), 'http://192.168.*'];

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db, { client }),
  baseURL: env.BETTER_AUTH_URL || 'http://localhost:3333',
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 dias
    updateAge: 60 * 60 * 24, // 1 dia
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'],
    },
    useSecureCookies: env.NODE_ENV === 'production' || env.NODE_ENV === 'staging',
    defaultCookieAttributes: {
      sameSite: env.NODE_ENV === 'production' || env.NODE_ENV === 'staging' ? 'none' : 'lax',
      secure: env.NODE_ENV === 'production' || env.NODE_ENV === 'staging',
      httpOnly: true,
    },
  },
  trustedOrigins,
});
