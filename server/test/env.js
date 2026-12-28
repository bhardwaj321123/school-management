// Loaded before the tests, so they never touch the real database or uploads.
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DB_NAME = 'school_test';
process.env.JWT_SECRET = 'test-secret';
process.env.UPLOAD_DIR = path.join(tmpdir(), 'school-test-uploads');
