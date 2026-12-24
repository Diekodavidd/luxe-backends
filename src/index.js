import mongoose from 'mongoose';
import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp();

async function start() {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log('MongoDB connected');
  } catch (err) {
    console.error(`MongoDB connection failed (${err.message}). The API is up but data routes will fail until MongoDB is reachable.`);
  }
  app.listen(env.port, () => {
    console.log(`Luxe Gatherings API listening on http://localhost:${env.port}`);
    if (env.jwtSecret.startsWith('dev-only')) console.warn('Warning: JWT_SECRET is not set. Set it in server/.env before deploying.');
  });
}
start();
