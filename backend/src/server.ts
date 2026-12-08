import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { seedDemoStudentIfMissing, seedMarketplaceCatalog } from './services/seedService';

async function startServer() {
  try {
    if (env.nodeEnv === 'production' && !env.cookieSecure) {
      throw new Error('COOKIE_SECURE=true is required in production.');
    }

    await connectDB();
    await seedMarketplaceCatalog();
    if (env.nodeEnv !== 'production') {
      await seedDemoStudentIfMissing();
    }

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`[HABITERRA] Backend running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('[HABITERRA] Failed to start backend server:', err);
    process.exit(1);
  }
}

startServer();
