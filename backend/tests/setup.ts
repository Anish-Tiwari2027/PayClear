import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const dedicatedTestUrl =
  process.env.TEST_DATABASE_URL ||
  (process.env.CI ? process.env.DATABASE_URL : undefined);

if (!dedicatedTestUrl) {
  throw new Error(
    '[TestSafety] TEST_DATABASE_URL is missing. Set TEST_DATABASE_URL to a dedicated *_test database before running Jest.'
  );
}

let dbName = '';
try {
  dbName = new URL(dedicatedTestUrl).pathname.replace(/^\//, '');
} catch {
  throw new Error('[TestSafety] Invalid TEST_DATABASE_URL format. Check the URL without sharing its credentials.');
}

if (!dbName || dbName === 'payclear' || !dbName.endsWith('_test')) {
  throw new Error(
    `[TestSafety] Refusing to run tests against non-test database "${dbName}". Database name must end with "_test" and must not be the application database.`
  );
}

process.env.DATABASE_URL = dedicatedTestUrl;
process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_QUEUE = 'true';
