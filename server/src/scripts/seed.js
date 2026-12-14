import bcrypt from 'bcryptjs';
import 'dotenv/config';
import prisma from '../db.js';

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
if (!email || password.length < 10) {
  console.error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 10 characters in server/.env first.');
  process.exit(1);
}

await prisma.adminUser.upsert({
  where: { email },
  update: { passwordHash: await bcrypt.hash(password, 12) },
  create: { email, passwordHash: await bcrypt.hash(password, 12) },
});
console.log(`Admin user ready: ${email}`);

const artists = [
  ['Teddy Afro', 'teddy-afro', 'Amharic pop and Ethio-jazz singer-songwriter, one of the best-selling artists in Ethiopia.'],
  ['Aster Aweke', 'aster-aweke', 'Legendary Ethiopian vocalist who has performed since the 1970s.'],
  ['Rophnan', 'rophnan', 'Electronic music producer and singer blending Ethiopian sounds with EDM.'],
  ['Gigi (Ejigayehu Shibabaw)', 'gigi', 'Singer known for blending traditional Ethiopian music with jazz and world music.'],
  ['Mahmoud Ahmed', 'mahmoud-ahmed', 'Pioneer of Ethio-jazz and the golden era of Addis Ababa music.'],
  ['Tilahun Gessesse', 'tilahun-gessesse', 'Beloved classic Ethiopian singer (1940-2009).'],
  ['Eyob Mekonnen', 'eyob-mekonnen', 'Popular Amharic pop singer.'],
  ['Zeritu Kebede', 'zeritu-kebede', 'Singer of modern Ethiopian pop.'],
  ['Abby Lakew', 'abby-lakew', 'Contemporary Ethiopian pop and R&B artist.'],
  ['Jano Band', 'jano-band', 'Ethiopian rock band from Addis Ababa.'],
  ['Hachalu Hundessa', 'hachalu-hundessa', 'Oromo singer and activist (1986-2020).'],
  ['Hamelmal Abate', 'hamelmal-abate', 'Oromo singer with a long-standing career.'],
  ['Gossaye Tesfaye', 'gossaye-tesfaye', 'Singer-songwriter known for Amharic ballads.'],
  ['Dawit Tsige', 'dawit-tsige', 'Amharic pop singer.'],
  ['Mikiyas Chernet', 'mikiyas-chernet', 'Amharic pop singer.'],
  ['Nhatty Man', 'nhatty-man', 'Singer and songwriter from Addis Ababa.'],
];

for (const [name, slug, bio] of artists) {
  await prisma.artist.upsert({
    where: { slug },
    update: {},
    create: { name, slug, bio },
  });
}
console.log(`Artists seeded (${artists.length}).`);
await prisma.$disconnect();
