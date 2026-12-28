// On a public server (DEMO_MODE=true) anyone may walk through School 1 and School 2 with one click.
// All other schools on the same server are real: they have passwords, and their data stays.
import { DEMO_SCHOOLS } from '../db/demoSchools.js';
import { currentSchool } from './db.js';

export const hasDemo = process.env.DEMO_MODE === 'true';
export const isDemoSchool = (code = currentSchool()) => hasDemo && Object.hasOwn(DEMO_SCHOOLS, code);
