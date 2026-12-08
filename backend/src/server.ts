import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { seedDemoStudentIfMissing, seedMarketplaceCatalog } from './services/seedService';

async function startServer() {
  try {
    await connectDB();
    await seedMarketplaceCatalog();
    await seedDemoStudentIfMissing();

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
