const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const founder = await prisma.user.upsert({
    where: { email: 'founder@kashicorepr.com' },
    update: {},
    create: {
      fullName: 'Founder Account',
      email: 'founder@kashicorepr.com',
      department: 'FOUNDER',
      role: 'ADMIN',
    },
  });
  console.log('Seeded founder/admin user:', founder.email);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
