function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatPrice(amount) {
  return Number(amount || 0).toLocaleString('fa-IR');
}

function formatDateFa(date) {
  if (!date) return 'نامشخص';
  return new Date(date).toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// استایل‌دار: پیام خوش‌آمدگویی اصلی
function formatWelcomeMessage(botName, firstName = '') {
  const greeting = firstName ? `${escapeHtml(firstName)} عزیز، به` : 'به';
  return (
    `🦅 <b>${greeting} فروشگاه ${escapeHtml(botName)} خوش آمدید</b>\n\n` +
    `<blockquote>⚡ اتصال پرسرعت، آی‌پی ثابت و تحویل آنی سرویس‌های V2Ray و WireGuard</blockquote>\n\n` +
    `از منوی زیر می‌توانید نوع سرویس دلخواه خود را انتخاب کنید، وضعیت سفارش‌هایتان را ببینید یا راهنمای اتصال را دریافت نمایید.`
  );
}

// استایل‌دار: پروفایل کاربری با جزئیات کامل
function formatUserProfile(user, stats) {
  const fullName =
    [user.first_name, user.last_name].filter(Boolean).join(' ') || 'کاربر';
  const username = user.username ? `@${escapeHtml(user.username)}` : 'ثبت‌نشده';
  return (
    `👤 <b>پروفایل کاربری شما</b>\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `• نام: <b>${escapeHtml(fullName)}</b>\n` +
    `• نام کاربری: ${username}\n` +
    `• شناسه عددی: <code>${user.id}</code>\n\n` +
    `<blockquote>` +
    `📊 آمار سفارش‌ها:\n` +
    `• کل سفارش‌ها: <b>${stats.total}</b>\n` +
    `• تایید و تحویل‌شده: <b>${stats.approved}</b>\n` +
    `• در انتظار بررسی: <b>${stats.pending}</b>\n` +
    `• مجموع پرداختی: <b>${formatPrice(stats.totalSpent)} تومان</b>` +
    `</blockquote>`
  );
}

// استایل‌دار: کارت نمایش دسته‌بندی سرویس برای کاربر
function formatCategoryCard(cat) {
  let msg = `${escapeHtml(cat.emoji)} <b>سرویس ${escapeHtml(cat.name)}</b>\n━━━━━━━━━━━━━━━━━━\n`;

  if (cat.description && cat.description.trim()) {
    msg += `<blockquote>✨ ${escapeHtml(cat.description)}</blockquote>\n\n`;
  }

  if (cat.isUnlimited) {
    if (cat.fixedPrice > 0) {
      msg += `💳 تعرفه سرویس نامحدود: <b>${formatPrice(cat.fixedPrice)} تومان</b>\n`;
    }
    msg += `\nبرای ثبت سفارش و دریافت اطلاعات کارت روی دکمه زیر بزنید.`;
  } else {
    if (cat.pricePerGbUnder10 > 0) {
      msg += `🔹 تعرفه زیر ۱۰ گیگ: <b>${formatPrice(cat.pricePerGbUnder10)} تومان</b> (هر گیگ)\n`;
    }
    if (cat.pricePerGbOver10 > 0) {
      msg += `🔸 تعرفه بالای ۱۰ گیگ: <b>${formatPrice(cat.pricePerGbOver10)} تومان</b> (هر گیگ)\n`;
    }
    msg += `\nلطفاً بازه حجم مورد نیاز خود را انتخاب کنید:`;
  }

  return msg;
}

// استایل‌دار: جزئیات یک سفارش خاص در پنل کاربری
function formatOrderDetail(order) {
  const statusLabels = {
    awaiting_receipt: '⏳ در انتظار ارسال فیش',
    pending_review: '🔎 در حال بررسی مدیریت',
    approved: '✅ تایید و تحویل شده',
    rejected: '❌ رد / لغو شده',
  };

  const volumeLabel =
    order.volumeTier === 'unlimited'
      ? '♾ نامحدود'
      : `${order.requestedGb} گیگابایت`;

  const amountText =
    order.amount > 0 ? `${formatPrice(order.amount)} تومان` : 'طبق تعرفه';

  let msg =
    `🧾 <b>جزئیات سفارش</b> <code>${escapeHtml(order.orderCode)}</code>\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `• سرویس: <b>${escapeHtml(order.planTitle)}</b>\n` +
    `• حجم: <b>${volumeLabel}</b>\n` +
    `• مبلغ: <b>${amountText}</b>\n` +
    `• تاریخ ثبت: ${formatDateFa(order.createdAt)}\n` +
    `• وضعیت: <b>${statusLabels[order.status] || order.status}</b>\n`;

  if (order.status === 'approved' && order.deliveredConfig) {
    msg +=
      `\n📩 <b>سرویس / پیام ارسالی مدیریت:</b>\n` +
      `<code>${escapeHtml(order.deliveredConfig)}</code>\n`;
  } else if (order.status === 'rejected' && order.rejectReason) {
    msg += `\n<blockquote>علت: ${escapeHtml(order.rejectReason)}</blockquote>\n`;
  }

  return msg;
}

// استایل‌دار: اطلاعات کارت به کارت با قابلیت کپی لمسی
function formatPaymentCard(order, env) {
  const volumeLabel =
    order.volumeTier === 'unlimited'
      ? '♾ نامحدود'
      : `${order.requestedGb} گیگابایت`;

  const amountLine =
    order.amount > 0
      ? `مبلغ قابل پرداخت: <b>${formatPrice(order.amount)} تومان</b>\n`
      : '';

  return (
    `💳 <b>اطلاعات پرداخت سفارش</b> <code>${escapeHtml(order.orderCode)}</code>\n\n` +
    `سرویس: <b>${escapeHtml(order.planTitle)}</b> (${volumeLabel})\n` +
    `${amountLine}\n` +
    `<blockquote>` +
    `شماره کارت (برای کپی لمس کنید):\n` +
    `<code>${escapeHtml(env.cardNumber)}</code>\n` +
    `به نام: <b>${escapeHtml(env.cardHolderName)}</b>` +
    `</blockquote>\n\n` +
    `پس از واریز، تصویر فیش را همینجا ارسال کنید.`
  );
}

// استایل‌دار: پیام تحویل کانفیگ یا متن ارسالی ادمین پس از تایید
function formatDeliveredConfig(order) {
  const content = order.deliveredConfig || '';
  const looksLikeUri = /^(vless|vmess|trojan|ss|hy2|tuic|wg):\/\//i.test(
    content.trim()
  );

  const bodyBlock = looksLikeUri
    ? `🔗 <b>لینک کانفیگ شما (برای کپی لمس کنید):</b>\n<code>${escapeHtml(content)}</code>`
    : `📩 <b>پیام / کانفیگ ارسالی از مدیریت:</b>\n<blockquote>${escapeHtml(content)}</blockquote>`;

  return (
    `🎉 <b>سفارش شما تایید و فعال شد!</b>\n\n` +
    `کد سفارش: <code>${escapeHtml(order.orderCode)}</code>\n` +
    `سرویس: <b>${escapeHtml(order.planTitle)}</b>\n\n` +
    `${bodyBlock}`
  );
}

// استایل‌دار: پیام اطلاع‌رسانی سرویس در کانال یا گروه
function formatChannelAnnouncement(cat, botUsername) {
  let msg =
    `🦅 <b>سرویس ${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)} فعال شد!</b>\n\n`;

  if (cat.description && cat.description.trim()) {
    msg += `<blockquote>✨ ${escapeHtml(cat.description)}</blockquote>\n\n`;
  }

  if (cat.isUnlimited && cat.fixedPrice > 0) {
    msg += `💳 قیمت: <b>${formatPrice(cat.fixedPrice)} تومان</b>\n`;
  } else {
    if (cat.pricePerGbUnder10 > 0) {
      msg += `🔹 زیر ۱۰ گیگ: <b>${formatPrice(cat.pricePerGbUnder10)} تومان</b> / گیگ\n`;
    }
    if (cat.pricePerGbOver10 > 0) {
      msg += `🔸 بالای ۱۰ گیگ: <b>${formatPrice(cat.pricePerGbOver10)} تومان</b> / گیگ\n`;
    }
  }

  if (botUsername) {
    msg += `\n🛒 سفارش مستقیم از ربات: @${escapeHtml(botUsername)}`;
  }

  return msg;
}

// استایل‌دار: راهنمای اتصال
function formatGuideMessage() {
  return (
    `📖 <b>راهنمای اتصال به سرویس‌ها</b>\n\n` +
    `<blockquote>` +
    `• اندروید: <b>v2rayNG</b>، <b>Hiddify</b> یا <b>WireGuard</b>\n` +
    `• آیفون (iOS): <b>Streisand</b>، <b>Shadowrocket</b> یا <b>WireGuard</b>\n` +
    `• ویندوز: <b>v2rayN</b>، <b>Hiddify</b> یا <b>WireGuard</b>\n` +
    `• مک‌بوک: <b>V2Box</b> یا <b>Streisand</b>` +
    `</blockquote>\n\n` +
    `۱. پس از تایید پرداخت، کانفیگ یا فایل ارسالی را از ربات دریافت کنید.\n` +
    `۲. وارد برنامه شوید و گزینه «افزودن از کلیپ‌بورد (Import from Clipboard)» را بزنید.\n` +
    `۳. روی دکمه اتصال بزنید و از اینترنت آزاد لذت ببرید.`
  );
}

module.exports = {
  escapeHtml,
  formatPrice,
  formatDateFa,
  formatWelcomeMessage,
  formatUserProfile,
  formatCategoryCard,
  formatOrderDetail,
  formatPaymentCard,
  formatDeliveredConfig,
  formatChannelAnnouncement,
  formatGuideMessage,
};
