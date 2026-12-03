const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: process.env.DB_URL } } });
p.$connect()
  .then(() => { console.log('PRISMA_DB_OK'); return p.$disconnect(); })
  .catch(e => { console.error('PRISMA_DB_FAIL', e.message); process.exit(1); });
