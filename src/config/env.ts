import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 3000),
  mongoUri: process.env.MONGO_URI ?? 'mongodb://localhost:27017/caja-panaderia',
  nodeEnv: process.env.NODE_ENV ?? 'development',
} as const;
