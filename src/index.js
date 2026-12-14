const mongoose = require('mongoose');
const { Telegraf } = require('telegraf');
const env = require('./config/env');
const { seedCatalog } = require('./utils/seedCatalog');
const { registerChatMemberHandlers } = require('./handlers/chatMemberHandlers');
const { registerUserHandlers } = require('./handlers/userHandlers');
const { registerAdminHandlers } = require('./handlers/adminHandlers');

async function bootstrap() {
  try {
    await mongoose.connect(env.mongodbUri);
    console.log('✅ اتصال به دیتابیس MongoDB برقرار شد.');

    await seedCatalog();
    console.log('✅ دسته‌بندی‌های پیش‌فرض کانفیگ بررسی و آماده شدند.');

    const bot = new Telegraf(env.botToken);

    bot.catch((err, ctx) => {
      console.error(`❌ خطا در پردازش آپدیت ${ctx.updateType}:`, err);
    });

    registerChatMemberHandlers(bot);
    registerAdminHandlers(bot);
    registerUserHandlers(bot);

    await bot.telegram.setMyCommands([
      { command: 'start', description: 'شروع و منوی اصلی' },
      { command: 'buy', description: 'خرید کانفیگ' },
      { command: 'orders', description: 'سفارشات من' },
      { command: 'profile', description: 'پروفایل من' },
      { command: 'guide', description: 'راهنمای اتصال' },
    ]);

    await bot.launch({
      allowedUpdates: ['message', 'callback_query', 'my_chat_member'],
    });
    console.log(`🦅 ربات ${env.botName} با موفقیت اجرا شد!`);

    const shutdown = async (signal) => {
      console.log(`\nدریافت سیگنال ${signal}، در حال توقف ایمن...`);
      bot.stop(signal);
      await mongoose.disconnect();
      process.exit(0);
    };

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('❌ خطا در راه‌اندازی ربات:', err);
    process.exit(1);
  }
}

bootstrap();
