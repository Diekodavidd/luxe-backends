import 'dotenv/config';

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export const env = {
  port: num(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/luxe-gatherings',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  admin: { email: process.env.ADMIN_EMAIL || 'admin@luxegatherings.co', password: process.env.ADMIN_PASSWORD || 'ChangeMe123!' },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'luxe-gatherings',
  },
  stripe: { secretKey: process.env.STRIPE_SECRET_KEY || '', webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '' },
  mail: {
    host: process.env.SMTP_HOST || '', port: num(process.env.SMTP_PORT, 587), user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'Luxe Gatherings <hello@luxegatherings.co>', studio: process.env.STUDIO_EMAIL || 'hello@luxegatherings.co',
  },
  pricing: {
    shippingFlat: num(process.env.SHIPPING_FLAT, 8),
    freeShippingOver: num(process.env.FREE_SHIPPING_OVER, 100),
    giftWrap: num(process.env.GIFT_WRAP_PRICE, 5),
    taxRate: num(process.env.TAX_RATE, 0.0825),
  },
};
env.isProd = env.nodeEnv === 'production';
