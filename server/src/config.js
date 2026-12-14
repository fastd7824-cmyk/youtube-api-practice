import 'dotenv/config';

function required(key) {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required environment variable: ${key}`);
  return v;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long.');

export const config = {
  
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  trustProxy: process.env.TRUST_PROXY === '1',
  clientOrigins: (process.env.CLIENT_ORIGINS || process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  databaseUrl: required('DATABASE_URL'),
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret,
  youtubeKey: process.env.YOUTUBE_API_KEY || '',
  tz: 'Africa/Addis_Ababa',
  enableCron: process.env.ENABLE_CRON !== 'false',
  statsCron: process.env.STATS_CRON || '0 */6 * * *',
  finalizeCron: process.env.FINALIZE_CRON || '55 23 * * 0',
  channelSyncCron: process.env.CHANNEL_SYNC_CRON || '30 3 * * *',
};

export const LANGUAGES = [
  'Amharic', 'Oromo', 'Tigrinya', 'Guragigna', 'Wolaytigna', 'Sidamigna',
  'Somali', 'Afar', 'English', 'Instrumental', 'Other',
];
