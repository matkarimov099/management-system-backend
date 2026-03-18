import { PrismaClient, Role, JobPosition, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Create default department
  const department = await prisma.department.upsert({
    where: { name: 'IT Department' },
    update: {},
    create: {
      name: 'IT Department',
      description: 'Information Technology Department',
    },
  });
  console.log(`✅ Department created: ${department.name} (${department.id})`);

  // 2. Create admin user with hashed password
  const hashedPassword = await bcrypt.hash('admin123', 10);

  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: hashedPassword,
      firstname: 'Admin',
      lastname: 'User',
      role: Role.ADMIN,
      jobPosition: JobPosition.FULLSTACK_DEVELOPER,
      status: UserStatus.ACTIVE,
      departmentId: department.id,
    },
  });
  console.log(`✅ Admin user created: ${adminUser.username} (${adminUser.id})`);
  console.log(`   Login: username=admin, password=admin123`);

  console.log('🌱 Seeding completed!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
