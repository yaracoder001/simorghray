const ConfigPlan = require('../models/ConfigPlan');

const DEFAULT_CATEGORIES = [
  {
    name: 'گیمینگ',
    emoji: '🎮',
    isUnlimited: false,
    pricePerGbUnder10: 0,
    pricePerGbOver10: 0,
    description: 'پینگ پایین و پایداری بالا ویژه بازی‌های آنلاین',
    sortOrder: 1,
  },
  {
    name: 'اختصاصی',
    emoji: '💎',
    isUnlimited: false,
    pricePerGbUnder10: 0,
    pricePerGbOver10: 0,
    description: 'سرورهای اختصاصی با سرعت و کیفیت تضمینی',
    sortOrder: 2,
  },
  {
    name: 'حجمی',
    emoji: '📊',
    isUnlimited: false,
    pricePerGbUnder10: 0,
    pricePerGbOver10: 0,
    description: 'بسته‌های اقتصادی بر اساس حجم مصرفی دلخواه شما',
    sortOrder: 3,
  },
  {
    name: 'نامحدود',
    emoji: '♾',
    isUnlimited: true,
    fixedPrice: 0,
    description: 'مصرف آزاد بدون محدودیت حجم',
    sortOrder: 4,
  },
  {
    name: 'WireGuard',
    emoji: '🛡',
    isUnlimited: false,
    pricePerGbUnder10: 0,
    pricePerGbOver10: 0,
    description: 'اتصال سریع و امن با پروتکل وایرگارد',
    sortOrder: 5,
  },
];

async function seedCatalog() {
  // حذف ایندکس و رکوردهای قدیمی از نسخه قبلی (در صورت وجود)
  try {
    await ConfigPlan.collection.dropIndex('category_1_subcategory_1');
  } catch (_) {}

  await ConfigPlan.deleteMany({
    $or: [{ name: { $exists: false } }, { name: null }],
  });

  await ConfigPlan.syncIndexes();

  for (const cat of DEFAULT_CATEGORIES) {
    await ConfigPlan.updateOne(
      { name: cat.name },
      { $setOnInsert: cat },
      { upsert: true }
    );
  }
}

module.exports = { seedCatalog, DEFAULT_CATEGORIES };
