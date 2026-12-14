const { Markup } = require('telegraf');
const ConfigPlan = require('../models/ConfigPlan');
const Order = require('../models/Order');
const AdminSession = require('../models/AdminSession');
const UserSession = require('../models/UserSession');
const env = require('../config/env');
const {
  formatWelcomeMessage,
  formatUserProfile,
  formatCategoryCard,
  formatOrderDetail,
  formatPaymentCard,
  formatPrice,
  formatGuideMessage,
  escapeHtml,
} = require('../utils/formatters');

function getMainMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🚀 خرید کانفیگ', 'user:categories')],
    [
      Markup.button.callback('📦 سفارش‌های من', 'user:orders'),
      Markup.button.callback('👤 پروفایل من', 'user:profile'),
    ],
    [Markup.button.callback('📖 راهنمای اتصال', 'user:guide')],
  ]);
}

function generateOrderCode() {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SR-${Date.now().toString().slice(-5)}-${rand}`;
}

function normalizeDigits(str = '') {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return String(str)
    .replace(/[۰-۹]/g, (d) => persian.indexOf(d))
    .replace(/[٠-٩]/g, (d) => arabic.indexOf(d));
}

async function getUserSession(userId) {
  let session = await UserSession.findOne({ userId });
  if (!session) {
    session = await UserSession.create({ userId });
  }
  return session;
}

async function showCategories(ctx, isEdit = false) {
  const categories = await ConfigPlan.find({ isActive: true }).sort({
    sortOrder: 1,
    createdAt: 1,
  });

  if (categories.length === 0) {
    const emptyKb = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 منوی اصلی', 'user:home')],
    ]);
    return isEdit
      ? ctx.editMessageText('در حال حاضر سرویسی برای انتخاب ثبت نشده است.', emptyKb)
      : ctx.reply('در حال حاضر سرویسی برای انتخاب ثبت نشده است.', emptyKb);
  }

  const buttons = [];
  for (let i = 0; i < categories.length; i += 2) {
    const c1 = categories[i];
    const row = [
      Markup.button.callback(`${c1.emoji} ${c1.name}`, `user:cat:${c1._id}`),
    ];
    if (categories[i + 1]) {
      const c2 = categories[i + 1];
      row.push(
        Markup.button.callback(`${c2.emoji} ${c2.name}`, `user:cat:${c2._id}`)
      );
    }
    buttons.push(row);
  }
  buttons.push([Markup.button.callback('🔙 منوی اصلی', 'user:home')]);

  const msg = '✨ لطفاً دسته‌بندی سرویس مورد نظر خود را انتخاب کنید:';
  return isEdit
    ? ctx.editMessageText(msg, Markup.inlineKeyboard(buttons))
    : ctx.reply(msg, Markup.inlineKeyboard(buttons));
}

async function showOrders(ctx, isEdit = false) {
  const orders = await Order.find({ userId: ctx.from.id })
    .sort({ createdAt: -1 })
    .limit(8);

  if (orders.length === 0) {
    const emptyKb = Markup.inlineKeyboard([
      [Markup.button.callback('🚀 خرید کانفیگ', 'user:categories')],
      [Markup.button.callback('🔙 منوی اصلی', 'user:home')],
    ]);
    return isEdit
      ? ctx.editMessageText('شما هنوز سفارشی ثبت نکرده‌اید.', emptyKb)
      : ctx.reply('شما هنوز سفارشی ثبت نکرده‌اید.', emptyKb);
  }

  const statusIcons = {
    awaiting_receipt: '⏳',
    pending_review: '🔎',
    approved: '✅',
    rejected: '❌',
  };

  const buttons = orders.map((ord) => [
    Markup.button.callback(
      `${statusIcons[ord.status] || '•'} ${ord.orderCode} — ${ord.planTitle}`,
      `user:order_detail:${ord._id}`
    ),
  ]);
  buttons.push([Markup.button.callback('🔙 منوی اصلی', 'user:home')]);

  const msg = 'برای مشاهده جزئیات و کانفیگ تحویلی، روی سفارش مورد نظر بزنید:';
  return isEdit
    ? ctx.editMessageText(msg, Markup.inlineKeyboard(buttons))
    : ctx.reply(msg, Markup.inlineKeyboard(buttons));
}

async function showProfile(ctx, isEdit = false) {
  const orders = await Order.find({ userId: ctx.from.id });
  const stats = {
    total: orders.length,
    approved: orders.filter((o) => o.status === 'approved').length,
    pending: orders.filter((o) => o.status === 'pending_review').length,
    totalSpent: orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (o.amount || 0), 0),
  };

  const opts = {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('📦 مشاهده سفارش‌ها', 'user:orders')],
      [Markup.button.callback('🔙 منوی اصلی', 'user:home')],
    ]),
  };

  const text = formatUserProfile(ctx.from, stats);
  return isEdit ? ctx.editMessageText(text, opts) : ctx.reply(text, opts);
}

async function showGuide(ctx, isEdit = false) {
  const opts = {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('🚀 خرید کانفیگ', 'user:categories')],
      [Markup.button.callback('🔙 منوی اصلی', 'user:home')],
    ]),
  };

  const text = formatGuideMessage();
  return isEdit ? ctx.editMessageText(text, opts) : ctx.reply(text, opts);
}

function registerUserHandlers(bot) {
  // ۵ دستور اصلی کاربران
  bot.start(async (ctx) => {
    await UserSession.updateOne(
      { userId: ctx.from.id },
      { $set: { state: 'idle', draftData: {} } }
    );
    await ctx.reply(formatWelcomeMessage(env.botName, ctx.from.first_name), {
      parse_mode: 'HTML',
      ...getMainMenuKeyboard(),
    });
  });

  bot.command('buy', (ctx) => showCategories(ctx, false));
  bot.command('orders', (ctx) => showOrders(ctx, false));
  bot.command('profile', (ctx) => showProfile(ctx, false));
  bot.command('guide', (ctx) => showGuide(ctx, false));

  bot.action('user:home', async (ctx) => {
    await ctx.answerCbQuery();
    await UserSession.updateOne(
      { userId: ctx.from.id },
      { $set: { state: 'idle', draftData: {} } }
    );
    await ctx.editMessageText(
      formatWelcomeMessage(env.botName, ctx.from.first_name),
      {
        parse_mode: 'HTML',
        ...getMainMenuKeyboard(),
      }
    );
  });

  bot.action('user:profile', async (ctx) => {
    await ctx.answerCbQuery();
    return showProfile(ctx, true);
  });

  bot.action('user:guide', async (ctx) => {
    await ctx.answerCbQuery();
    return showGuide(ctx, true);
  });

  bot.action('user:categories', async (ctx) => {
    await ctx.answerCbQuery();
    return showCategories(ctx, true);
  });

  bot.action('user:orders', async (ctx) => {
    await ctx.answerCbQuery();
    return showOrders(ctx, true);
  });

  // انتخاب دسته‌بندی: اگر نامحدود بود مستقیم سفارش؛ وگرنه دکمه‌های زیر ۱۰ گیگ / بالای ۱۰ گیگ
  bot.action(/^user:cat:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const cat = await ConfigPlan.findById(ctx.match[1]);
    if (!cat || !cat.isActive) {
      return ctx.reply('این دسته‌بندی در حال حاضر فعال نیست.');
    }

    const buttons = [];
    if (cat.isUnlimited) {
      buttons.push([
        Markup.button.callback(
          '🛍 ثبت سفارش و دریافت اطلاعات کارت',
          `user:buy_unlimited:${cat._id}`
        ),
      ]);
    } else {
      buttons.push([
        Markup.button.callback(
          '🔹 زیر ۱۰ گیگابایت',
          `user:tier:${cat._id}:under_10`
        ),
        Markup.button.callback(
          '🔸 بالای ۱۰ گیگابایت',
          `user:tier:${cat._id}:over_10`
        ),
      ]);
    }
    buttons.push([
      Markup.button.callback('🔙 بازگشت به دسته‌ها', 'user:categories'),
    ]);

    await ctx.editMessageText(formatCategoryCard(cat), {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(buttons),
    });
  });

  // انتخاب زیر ۱۰ گیگ یا بالای ۱۰ گیگ -> درخواست عدد گیگ از کاربر
  bot.action(/^user:tier:([a-f\d]{24}):(under_10|over_10)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const cat = await ConfigPlan.findById(ctx.match[1]);
    if (!cat || !cat.isActive) {
      return ctx.reply('این سرویس در دسترس نیست.');
    }

    const tier = ctx.match[2];
    const session = await getUserSession(ctx.from.id);
    session.state = 'awaiting_gb_input';
    session.draftData = { planId: String(cat._id), tier };
    await session.save();

    const promptMsg =
      tier === 'under_10'
        ? `🔹 مقدار حجم مورد نیاز خود برای سرویس «${cat.name}» را بین ۱ تا ۹ گیگابایت بنویسید (مثلاً 5):`
        : `🔸 مقدار حجم مورد نیاز خود برای سرویس «${cat.name}» را (۱۰ گیگابایت یا بیشتر) بنویسید (مثلاً 25):`;

    await ctx.reply(
      promptMsg,
      Markup.inlineKeyboard([
        [Markup.button.callback('❌ انصراف', 'user:home')],
      ])
    );
  });

  // ثبت سفارش سرویس نامحدود
  bot.action(/^user:buy_unlimited:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const cat = await ConfigPlan.findById(ctx.match[1]);
    if (!cat || !cat.isActive) {
      return ctx.reply('این سرویس در دسترس نیست.');
    }

    await Order.updateMany(
      { userId: ctx.from.id, status: 'awaiting_receipt' },
      { $set: { status: 'rejected', rejectReason: 'ثبت سفارش جدید توسط کاربر' } }
    );

    const order = await Order.create({
      orderCode: generateOrderCode(),
      userId: ctx.from.id,
      username: ctx.from.username || '',
      fullName: [ctx.from.first_name, ctx.from.last_name]
        .filter(Boolean)
        .join(' '),
      planId: cat._id,
      planTitle: `${cat.emoji} ${cat.name}`,
      volumeTier: 'unlimited',
      requestedGb: 0,
      amount: cat.fixedPrice || 0,
      status: 'awaiting_receipt',
    });

    await ctx.reply(formatPaymentCard(order, env), {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [
          Markup.button.callback(
            '❌ انصراف از سفارش',
            `user:cancel_order:${order._id}`
          ),
        ],
      ]),
    });
  });

  bot.action(/^user:cancel_order:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery('سفارش لغو شد.');
    await Order.findOneAndUpdate(
      { _id: ctx.match[1], userId: ctx.from.id, status: 'awaiting_receipt' },
      { $set: { status: 'rejected', rejectReason: 'لغو توسط کاربر' } }
    );
    await ctx.reply('سفارش شما لغو شد. هر زمان مایل بودید می‌توانید خرید جدید ثبت کنید.');
  });

  bot.action(/^user:order_detail:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const order = await Order.findOne({
      _id: ctx.match[1],
      userId: ctx.from.id,
    });
    if (!order) return ctx.reply('سفارش یافت نشد.');

    await ctx.editMessageText(formatOrderDetail(order), {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت به سفارش‌ها', 'user:orders')],
      ]),
    });
  });

  // دریافت عدد گیگ مورد نیاز از کاربر
  bot.on('text', async (ctx, next) => {
    const raw = ctx.message.text.trim();
    if (raw.startsWith('/')) return next();

    const session = await getUserSession(ctx.from.id);
    if (session.state !== 'awaiting_gb_input') return next();

    const gb = Number(normalizeDigits(raw).replace(/[^\d.]/g, ''));
    if (Number.isNaN(gb) || gb <= 0) {
      return ctx.reply('لطفاً فقط عدد گیگ مورد نیاز خود را بنویسید (مثلاً 5 یا 20):');
    }

    const { planId, tier } = session.draftData || {};
    if (tier === 'under_10' && gb >= 10) {
      return ctx.reply('شما بخش زیر ۱۰ گیگ را انتخاب کرده‌اید. لطفاً عددی بین ۱ تا ۹ وارد کنید:');
    }
    if (tier === 'over_10' && gb < 10) {
      return ctx.reply('شما بخش بالای ۱۰ گیگ را انتخاب کرده‌اید. لطفاً عدد ۱۰ یا بیشتر وارد کنید:');
    }

    const cat = await ConfigPlan.findById(planId);
    session.state = 'idle';
    session.draftData = {};
    await session.save();

    if (!cat || !cat.isActive) {
      return ctx.reply('این دسته‌بندی در حال حاضر در دسترس نیست.');
    }

    const unitPrice =
      tier === 'under_10' ? cat.pricePerGbUnder10 : cat.pricePerGbOver10;
    const totalAmount = unitPrice > 0 ? Math.round(gb * unitPrice) : 0;

    await Order.updateMany(
      { userId: ctx.from.id, status: 'awaiting_receipt' },
      { $set: { status: 'rejected', rejectReason: 'ثبت سفارش جدید توسط کاربر' } }
    );

    const order = await Order.create({
      orderCode: generateOrderCode(),
      userId: ctx.from.id,
      username: ctx.from.username || '',
      fullName: [ctx.from.first_name, ctx.from.last_name]
        .filter(Boolean)
        .join(' '),
      planId: cat._id,
      planTitle: `${cat.emoji} ${cat.name}`,
      volumeTier: tier,
      requestedGb: gb,
      amount: totalAmount,
      status: 'awaiting_receipt',
    });

    await ctx.reply(formatPaymentCard(order, env), {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [
          Markup.button.callback(
            '❌ انصراف از سفارش',
            `user:cancel_order:${order._id}`
          ),
        ],
      ]),
    });
  });

  // دریافت عکس فیش واریزی از کاربر
  bot.on('photo', async (ctx, next) => {
    const adminSession = await AdminSession.findOne({ userId: ctx.from.id });
    if (
      adminSession &&
      adminSession.isAuthenticated &&
      adminSession.state !== 'idle'
    ) {
      return next();
    }

    const pendingOrder = await Order.findOne({
      userId: ctx.from.id,
      status: 'awaiting_receipt',
    }).sort({ createdAt: -1 });

    if (!pendingOrder) {
      return ctx.reply(
        'سفارش فعالی در انتظار فیش برای شما یافت نشد. لطفاً ابتدا از بخش خرید کانفیگ یک سرویس انتخاب کنید.'
      );
    }

    const photos = ctx.message.photo;
    const bestPhoto = photos[photos.length - 1];

    pendingOrder.receiptFileId = bestPhoto.file_id;
    pendingOrder.status = 'pending_review';
    await pendingOrder.save();

    await ctx.reply(
      `فیش واریزی شما برای سفارش ${pendingOrder.orderCode} دریافت شد و برای بررسی به مدیریت ارسال گردید.`
    );

    const admins = await AdminSession.find({ isAuthenticated: true });
    const userTag = pendingOrder.username
      ? `@${pendingOrder.username}`
      : pendingOrder.fullName || String(pendingOrder.userId);

    const volumeLabel =
      pendingOrder.volumeTier === 'unlimited'
        ? '♾ نامحدود'
        : `${pendingOrder.requestedGb} گیگابایت`;

    const amountLine =
      pendingOrder.amount > 0
        ? `مبلغ: <b>${formatPrice(pendingOrder.amount)} تومان</b>`
        : 'مبلغ: طبق تعرفه';

    for (const admin of admins) {
      try {
        await ctx.telegram.sendPhoto(admin.userId, bestPhoto.file_id, {
          caption:
            `🧾 <b>فیش واریزی جدید</b>\n` +
            `کد سفارش: <code>${escapeHtml(pendingOrder.orderCode)}</code>\n` +
            `خریدار: ${escapeHtml(userTag)} (<code>${pendingOrder.userId}</code>)\n` +
            `سرویس: <b>${escapeHtml(pendingOrder.planTitle)}</b> — <b>${volumeLabel}</b>\n` +
            `${amountLine}`,
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback(
                '✅ تایید و ارسال',
                `admin:approve:${pendingOrder._id}`
              ),
              Markup.button.callback(
                '❌ رد سفارش',
                `admin:reject:${pendingOrder._id}`
              ),
            ],
          ]),
        });
      } catch (err) {
        console.error(`Failed to notify admin ${admin.userId}:`, err.message);
      }
    }
  });
}

module.exports = { registerUserHandlers, getMainMenuKeyboard };
