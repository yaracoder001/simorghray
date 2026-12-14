require('dotenv').config();

const REQUIRED_VARS = [
  'BOT_TOKEN',
  'ADMIN_PASSWORD',
  'CARD_NUMBER',
  'CARD_HOLDER_NAME',
  'MONGODB_URI',
];

function validateEnv() {
  const missing = REQUIRED_VARS.filter(
    (key) => !process.env[key] || process.env[key].trim() === ''
  );

  if (missing.length > 0) {
    console.error('❌ متغیرهای محیطی الزامی زیر تنظیم نشده‌اند:');
    missing.forEach((key) => console.error(`   - ${key}`));
    console.error('\nلطفاً فایل .env را بر اساس .env.example تکمیل کنید.');
    process.exit(1);
  }

  return {
    botToken: process.env.BOT_TOKEN.trim(),
    adminPassword: process.env.ADMIN_PASSWORD.trim(),
    cardNumber: process.env.CARD_NUMBER.trim(),
    cardHolderName: process.env.CARD_HOLDER_NAME.trim(),
    mongodbUri: process.env.MONGODB_URI.trim(),
    botName: (process.env.BOT_NAME || 'سیمرغ‌ری').trim(),
  };
}

module.exports = validateEnv();
