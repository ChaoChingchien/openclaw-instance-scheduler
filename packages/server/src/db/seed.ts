import 'dotenv/config';
import { getSqlite, closeDb } from './connection.js';
import { generateId, hashPassword } from '../auth/crypto.js';

/**
 * Seed script: creates the initial super admin account + a demo org.
 * Run: npx tsx src/db/seed.ts
 */
async function seed() {
  const sqlite = getSqlite();

  // Check if super admin already exists
  const existing = sqlite.prepare("SELECT id FROM users WHERE role = 'super_admin'").get() as any;
  if (existing) {
    console.log('Super admin already exists, skipping seed.');
    closeDb();
    return;
  }

  const now = new Date().toISOString();

  // Create super admin org
  const superOrgId = generateId('org');
  sqlite.prepare(`
    INSERT INTO organizations (id, name, slug, status, max_members, config, created_at, updated_at)
    VALUES (?, ?, ?, 'active', 999, '{}', ?, ?)
  `).run(superOrgId, '超级管理员组', 'super-admin', now, now);

  // Create super admin user
  const superUserId = generateId('user');
  const password = process.env.SEED_SUPER_PASSWORD || 'admin123';
  sqlite.prepare(`
    INSERT INTO users (id, org_id, email, password_hash, role, display_name, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'super_admin', '超级管理员', 'active', ?, ?)
  `).run(superUserId, superOrgId, 'admin@openclaw.local', hashPassword(password), now, now);

  console.log(`✅ Super admin created`);
  console.log(`   Email:    admin@openclaw.local`);
  console.log(`   Password: ${password}`);
  console.log(`   User ID:  ${superUserId}`);
  console.log(`   Org ID:   ${superOrgId}`);

  // Create a demo org with a demo user
  const demoOrgId = generateId('org');
  sqlite.prepare(`
    INSERT INTO organizations (id, name, slug, status, max_members, config, created_at, updated_at)
    VALUES (?, ?, ?, 'active', 10, '{}', ?, ?)
  `).run(demoOrgId, '演示团队', 'demo-team', now, now);

  const demoUserId = generateId('user');
  sqlite.prepare(`
    INSERT INTO users (id, org_id, email, password_hash, role, display_name, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'team_admin', '演示管理员', 'active', ?, ?)
  `).run(demoUserId, demoOrgId, 'demo@openclaw.local', hashPassword('demo123'), now, now);

  // Create instance for demo org
  sqlite.prepare(`
    INSERT INTO instances (id, org_id, status, workspace, model, cpu_limit, memory_limit, created_at, updated_at)
    VALUES (?, ?, 'creating', ?, 'claude-sonnet-4-6', 1, 512, ?, ?)
  `).run(generateId('inst'), demoOrgId, `./data/workspaces/${demoOrgId}`, now, now);

  console.log(`✅ Demo team created`);
  console.log(`   Email:    demo@openclaw.local`);
  console.log(`   Password: demo123`);

  closeDb();
}

seed().catch(console.error);
