import bcrypt from 'bcrypt';
import prisma from '../config/database';

const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim();
const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;

if (!name || name.length < 2 || name.length > 100) {
  throw new Error('ADMIN_BOOTSTRAP_NAME must contain 2 to 100 characters.');
}
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  throw new Error('ADMIN_BOOTSTRAP_EMAIL must be a valid email address.');
}
if (!password || password.length < 12 || password.length > 72) {
  throw new Error('ADMIN_BOOTSTRAP_PASSWORD must contain 12 to 72 characters.');
}

const bootstrap = async () => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'ADMIN') {
      throw new Error('Refusing to change an existing account role with the bootstrap command.');
    }
    if (existing.status !== 'ACTIVE') {
      await prisma.user.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', isVerified: true },
      });
    }
  } else {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: 'ADMIN',
        status: 'ACTIVE',
        isVerified: true,
      },
    });
  }
  console.log('[ExpenseAI admin bootstrap] Administrator is ready.');
};

bootstrap()
  .finally(() => prisma.$disconnect())
  .catch((error: unknown) => {
    console.error('[ExpenseAI admin bootstrap] Bootstrap failed.');
    process.exitCode = 1;
  });
