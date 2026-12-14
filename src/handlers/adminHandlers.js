const { Markup } = require("telegraf");
const ConfigPlan = require("../models/ConfigPlan");
const Order = require("../models/Order");
const ManagedChat = require("../models/ManagedChat");
const ChannelPost = require("../models/ChannelPost");
const AdminSession = require("../models/AdminSession");
const env = require("../config/env");
const {
  formatPrice,
  formatDeliveredConfig,
  formatChannelAnnouncement,
  escapeHtml,
} = require("../utils/formatters");

function normalizeDigits(str = "") {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return String(str)
    .replace(/[۰-۹]/g, (d) => persian.indexOf(d))
    .replace(/[٠-٩]/g, (d) => arabic.indexOf(d));
}

async function getSession(userId) {
  let session = await AdminSession.findOne({ userId });
  if (!session) {
    session = await AdminSession.create({ userId });
  }
  return session;
}

function getAdminMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("🗂 مدیریت و قیمت‌گذاری دسته‌ها", "admin:cats")],
    [
      Markup.button.callback("🧾 سفارش‌های در انتظار", "admin:pending_orders"),
      Markup.button.callback("📢 مدیریت کانال و گروه", "admin:chats"),
    ],
    [
      Markup.button.callback("🔙 منوی کاربری", "user:home"),
      Markup.button.callback("🚪 خروج از پنل", "admin:logout"),
    ],
  ]);
}

async function sendAdminPanel(ctx, edit = false) {
  const pendingCount = await Order.countDocuments({ status: "pending_review" });
  const catsCount = await ConfigPlan.countDocuments({ isActive: true });
  const chatsCount = await ManagedChat.countDocuments({ isAdmin: true });

  const text =
    `🔐 <b>پنل مدیریت ${escapeHtml(env.botName)}</b>\n\n` +
    `• دسته‌بندی‌های فعال: <b>${catsCount}</b>\n` +
    `• سفارش‌های در انتظار تایید: <b>${pendingCount}</b>\n` +
    `• کانال/گروه‌های متصل: <b>${chatsCount}</b>`;

  if (edit) {
    return ctx.editMessageText(text, {
      parse_mode: "HTML",
      ...getAdminMenuKeyboard(),
    });
  }
  return ctx.reply(text, {
    parse_mode: "HTML",
    ...getAdminMenuKeyboard(),
  });
}

function registerAdminHandlers(bot) {
  // ورود مخفی و امن فقط با دستور /panel
  bot.command("panel", async (ctx) => {
    const session = await getSession(ctx.from.id);

    if (session.isAuthenticated) {
      session.state = "idle";
      session.draftData = {};
      await session.save();
      return sendAdminPanel(ctx, false);
    }

    session.state = "awaiting_password";
    session.draftData = {};
    await session.save();

    return ctx.reply(
      "لطفاً رمز عبور پنل مدیریت را ارسال کنید (یا /cancel بزنید):",
    );
  });

  bot.command("cancel", async (ctx) => {
    const session = await getSession(ctx.from.id);
    session.state = "idle";
    session.draftData = {};
    await session.save();
    await ctx.reply("عملیات فعلی لغو شد.");
  });

  bot.action("admin:panel", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) {
      return ctx.reply("ابتدا با دستور /panel وارد شوید.");
    }
    session.state = "idle";
    session.draftData = {};
    await session.save();
    return sendAdminPanel(ctx, true);
  });

  bot.action("admin:logout", async (ctx) => {
    await ctx.answerCbQuery("خارج شدید.");
    const session = await getSession(ctx.from.id);
    session.isAuthenticated = false;
    session.state = "idle";
    session.draftData = {};
    await session.save();
    await ctx.editMessageText("با موفقیت از پنل مدیریت خارج شدید.");
  });

  // مدیریت و قیمت‌گذاری دسته‌بندی‌ها
  bot.action("admin:cats", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const cats = await ConfigPlan.find().sort({ sortOrder: 1, createdAt: 1 });
    const buttons = cats.map((c) => {
      const statusIcon = c.isActive ? "🟢" : "🔴";
      const priceSummary = c.isUnlimited
        ? `${formatPrice(c.fixedPrice)} ت`
        : `${formatPrice(c.pricePerGbUnder10)} / ${formatPrice(c.pricePerGbOver10)} ت`;
      return [
        Markup.button.callback(
          `${statusIcon} ${c.emoji} ${c.name} (${priceSummary})`,
          `admin:cat_detail:${c._id}`,
        ),
      ];
    });
    buttons.push([
      Markup.button.callback("➕ افزودن دسته‌بندی جدید", "admin:add_cat"),
    ]);
    buttons.push([Markup.button.callback("🔙 بازگشت", "admin:panel")]);

    await ctx.editMessageText(
      "برای قیمت‌گذاری هر گیگ (زیر ۱۰ / بالای ۱۰ گیگ) یا ویرایش، روی دسته مورد نظر بزنید:",
      Markup.inlineKeyboard(buttons),
    );
  });

  bot.action("admin:add_cat", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "add_cat_details";
    session.draftData = {};
    await session.save();

    await ctx.reply(
      `مشخصات دسته‌بندی جدید را در یک پیام بفرستید:\n\n` +
        `الگو:\nایموجی | نام دسته | نوع (حجمی یا نامحدود) | توضیحات (اختیاری)\n\n` +
        `مثال:\n🚀 | توربو | حجمی | مناسب دانلود و استریم پرسرعت`,
    );
  });

  bot.action(/^admin:cat_detail:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const cat = await ConfigPlan.findById(ctx.match[1]);
    if (!cat) return ctx.reply("دسته‌بندی یافت نشد.");

    let priceInfo = "";
    const priceButtons = [];
    if (cat.isUnlimited) {
      priceInfo = `💰 قیمت ثابت: ${formatPrice(cat.fixedPrice)} تومان`;
      priceButtons.push([
        Markup.button.callback(
          "💰 تغییر قیمت ثابت",
          `admin:price_fixed:${cat._id}`,
        ),
      ]);
    } else {
      priceInfo =
        `🔹 قیمت هر گیگ (زیر ۱۰ گیگ): ${formatPrice(cat.pricePerGbUnder10)} تومان\n` +
        `🔸 قیمت هر گیگ (بالای ۱۰ گیگ): ${formatPrice(cat.pricePerGbOver10)} تومان`;
      priceButtons.push([
        Markup.button.callback(
          "🔹 قیمت زیر ۱۰ گیگ",
          `admin:price_under10:${cat._id}`,
        ),
        Markup.button.callback(
          "🔸 قیمت بالای ۱۰ گیگ",
          `admin:price_over10:${cat._id}`,
        ),
      ]);
    }

    const text =
      `${cat.emoji} دسته‌بندی: ${cat.name}\n` +
      `نوع: ${cat.isUnlimited ? "نامحدود" : "حجمی (زیر ۱۰ / بالای ۱۰ گیگ)"}\n` +
      `${priceInfo}\n` +
      `توضیحات: ${cat.description || "ندارد"}\n` +
      `وضعیت: ${cat.isActive ? "فعال" : "غیرفعال"}`;

    await ctx.editMessageText(
      text,
      Markup.inlineKeyboard([
        ...priceButtons,
        [
          Markup.button.callback(
            "✏️ تغییر نام و ایموجی",
            `admin:rename_cat:${cat._id}`,
          ),
          Markup.button.callback(
            "📝 ویرایش توضیحات",
            `admin:desc_cat:${cat._id}`,
          ),
        ],
        [
          Markup.button.callback(
            "📢 اطلاع‌رسانی در کانال",
            `admin:announce_cat:${cat._id}`,
          ),
          Markup.button.callback(
            cat.isActive ? "⏸ غیرفعال کردن" : "▶️ فعال کردن",
            `admin:toggle_cat:${cat._id}`,
          ),
        ],
        [
          Markup.button.callback("🗑 حذف دسته", `admin:del_cat:${cat._id}`),
          Markup.button.callback("🔙 بازگشت", "admin:cats"),
        ],
      ]),
    );
  });

  bot.action(/^admin:price_under10:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "price_under10";
    session.draftData = { catId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "قیمت هر گیگابایت برای سفارش‌های زیر ۱۰ گیگ را به تومان وارد کنید (مثلاً 12000):",
    );
  });

  bot.action(/^admin:price_over10:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "price_over10";
    session.draftData = { catId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "قیمت هر گیگابایت برای سفارش‌های بالای ۱۰ گیگ را به تومان وارد کنید (مثلاً 9000):",
    );
  });

  bot.action(/^admin:price_fixed:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "price_fixed";
    session.draftData = { catId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "قیمت ثابت سرویس نامحدود را به تومان وارد کنید (مثلاً 250000):",
    );
  });

  bot.action(/^admin:rename_cat:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "rename_cat";
    session.draftData = { catId: ctx.match[1] };
    await session.save();

    await ctx.reply("نام و ایموجی جدید را بفرستید (مثال: ⚡ | اختصاصی VIP):");
  });

  bot.action(/^admin:desc_cat:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "desc_cat";
    session.draftData = { catId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "توضیحات جدید این دسته‌بندی را بنویسید (برای حذف توضیحات «ندارد» بفرستید):",
    );
  });

  bot.action(/^admin:toggle_cat:([a-f\d]{24})$/, async (ctx) => {
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return ctx.answerCbQuery();

    const cat = await ConfigPlan.findById(ctx.match[1]);
    if (!cat) return ctx.answerCbQuery("یافت نشد.");

    cat.isActive = !cat.isActive;
    await cat.save();
    await ctx.answerCbQuery(cat.isActive ? "فعال شد." : "غیرفعال شد.");
    return ctx.editMessageText(
      `وضعیت «${cat.emoji} ${cat.name}» به ${cat.isActive ? "فعال" : "غیرفعال"} تغییر کرد.`,
      Markup.inlineKeyboard([
        [Markup.button.callback("🔙 بازگشت", `admin:cat_detail:${cat._id}`)],
      ]),
    );
  });

  bot.action(/^admin:del_cat:([a-f\d]{24})$/, async (ctx) => {
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return ctx.answerCbQuery();

    await ConfigPlan.findByIdAndDelete(ctx.match[1]);
    await ctx.answerCbQuery("حذف شد.");
    await ctx.editMessageText(
      "دسته‌بندی با موفقیت حذف شد.",
      Markup.inlineKeyboard([
        [Markup.button.callback("🔙 بازگشت به دسته‌ها", "admin:cats")],
      ]),
    );
  });

  // اطلاع‌رسانی دسته‌بندی در کانال یا گروه
  bot.action(/^admin:announce_cat:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const chats = await ManagedChat.find({ isAdmin: true });
    if (chats.length === 0) {
      return ctx.reply(
        "هنوز هیچ کانال یا گروهی متصل نشده است. ربات را به کانال یا گروه اضافه و ادمین کنید، یا از بخش «مدیریت کانال و گروه» آیدی را دستی ثبت کنید.",
      );
    }

    const buttons = chats.map((c) => [
      Markup.button.callback(
        `${c.type === "channel" ? "📣" : "👥"} ${c.title}`,
        `admin:send_announce:${ctx.match[1]}:${c.chatId}`,
      ),
    ]);
    buttons.push([Markup.button.callback("🔙 بازگشت", "admin:panel")]);

    await ctx.reply(
      "کانال یا گروه مقصد را برای ارسال اطلاع‌رسانی انتخاب کنید:",
      Markup.inlineKeyboard(buttons),
    );
  });

  bot.action(/^admin:send_announce:([a-f\d]{24}):(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const cat = await ConfigPlan.findById(ctx.match[1]);
    const chatId = ctx.match[2];
    const chat = await ManagedChat.findOne({ chatId });
    if (!cat) return ctx.reply("دسته یافت نشد.");

    try {
      const botInfo = await ctx.telegram.getMe();
      const text = formatChannelAnnouncement(cat, botInfo.username);
      const sent = await ctx.telegram.sendMessage(chatId, text, {
        parse_mode: "HTML",
      });

      await ChannelPost.create({
        chatId,
        chatTitle: chat ? chat.title : chatId,
        messageId: sent.message_id,
        text,
        planId: cat._id,
        postedBy: ctx.from.id,
      });

      await ctx.reply(
        `اطلاع‌رسانی با موفقیت در «${chat ? chat.title : chatId}» منتشر شد (شناسه پیام: ${sent.message_id}).`,
      );
    } catch (err) {
      await ctx.reply(`خطا در ارسال پیام به کانال/گروه: ${err.message}`);
    }
  });

  // بررسی سفارش‌های در انتظار
  bot.action("admin:pending_orders", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const orders = await Order.find({ status: "pending_review" }).sort({
      createdAt: 1,
    });
    if (orders.length === 0) {
      return ctx.editMessageText(
        "هیچ سفارش در انتظار تاییدی وجود ندارد.",
        Markup.inlineKeyboard([
          [Markup.button.callback("🔙 بازگشت", "admin:panel")],
        ]),
      );
    }

    const buttons = orders.map((ord) => {
      const vol =
        ord.volumeTier === "unlimited" ? "نامحدود" : `${ord.requestedGb}G`;
      return [
        Markup.button.callback(
          `🧾 ${ord.orderCode} — ${ord.planTitle} (${vol})`,
          `admin:view_order:${ord._id}`,
        ),
      ];
    });
    buttons.push([Markup.button.callback("🔙 بازگشت", "admin:panel")]);

    await ctx.editMessageText(
      "سفارش‌های در انتظار بررسی:",
      Markup.inlineKeyboard(buttons),
    );
  });

  bot.action(/^admin:view_order:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const order = await Order.findById(ctx.match[1]);
    if (!order) return ctx.reply("سفارش یافت نشد.");

    const vol =
      order.volumeTier === "unlimited"
        ? "نامحدود"
        : `${order.requestedGb} گیگابایت`;

    const caption =
      `کد سفارش: ${order.orderCode}\n` +
      `خریدار: ${order.username ? "@" + order.username : order.fullName} (${order.userId})\n` +
      `سرویس: ${order.planTitle} — ${vol}\n` +
      `مبلغ: ${order.amount > 0 ? formatPrice(order.amount) + " تومان" : "طبق تعرفه"}`;

    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback(
          "✅ تایید و ارسال",
          `admin:approve:${order._id}`,
        ),
        Markup.button.callback("❌ رد سفارش", `admin:reject:${order._id}`),
      ],
    ]);

    if (order.receiptFileId) {
      await ctx.replyWithPhoto(order.receiptFileId, { caption, ...kb });
    } else {
      await ctx.reply(caption, kb);
    }
  });

  // تایید سفارش و ارسال کانفیگ یا پیام دلخواه توسط ادمین
  bot.action(/^admin:approve:([a-f\d]{24})$/, async (ctx) => {
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated)
      return ctx.answerCbQuery("ابتدا با /panel وارد شوید.");

    const order = await Order.findById(ctx.match[1]);
    if (!order) return ctx.answerCbQuery("سفارش یافت نشد.");
    if (order.status !== "pending_review") {
      return ctx.answerCbQuery("این سفارش قبلاً بررسی شده است.");
    }

    session.state = "deliver_order_content";
    session.draftData = { orderId: String(order._id) };
    await session.save();

    await ctx.answerCbQuery();
    await ctx.reply(
      `سفارش ${order.orderCode} (${order.planTitle}) انتخاب شد.\nحالا لینک کانفیگ یا هر پیامی که می‌خواهید برای مشتری ارسال شود را بفرستید:`,
    );
  });

  bot.action(/^admin:reject:([a-f\d]{24})$/, async (ctx) => {
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated)
      return ctx.answerCbQuery("ابتدا با /panel وارد شوید.");

    const order = await Order.findById(ctx.match[1]);
    if (!order) return ctx.answerCbQuery("سفارش یافت نشد.");
    if (order.status !== "pending_review") {
      return ctx.answerCbQuery("این سفارش قبلاً بررسی شده است.");
    }

    session.state = "reject_reason";
    session.draftData = { orderId: String(order._id) };
    await session.save();

    await ctx.answerCbQuery();
    await ctx.reply("دلیل رد سفارش را بنویسید (یا «ندارد» ارسال کنید):");
  });

  // بخش مدیریت کانال‌ها و گروه‌ها
  bot.action("admin:chats", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const chats = await ManagedChat.find({ isAdmin: true }).sort({
      updatedAt: -1,
    });
    const buttons = chats.map((c) => [
      Markup.button.callback(
        `${c.type === "channel" ? "📣" : "👥"} ${c.title}`,
        `admin:chat_menu:${c.chatId}`,
      ),
    ]);
    buttons.push([
      Markup.button.callback("➕ ثبت دستی کانال/گروه", "admin:add_chat_manual"),
    ]);
    buttons.push([Markup.button.callback("🔙 بازگشت", "admin:panel")]);

    const msg =
      chats.length > 0
        ? "کانال‌ها و گروه‌هایی که ربات در آن‌ها ادمین است:"
        : "هنوز کانال یا گروهی ثبت نشده است. ربات را در کانال/گروه ادمین کنید یا به صورت دستی ثبت نمایید.";

    await ctx.editMessageText(msg, Markup.inlineKeyboard(buttons));
  });

  bot.action("admin:add_chat_manual", async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "add_chat_manual";
    session.draftData = {};
    await session.save();

    await ctx.reply(
      "آیدی عددی (مثل -1001234567890) یا یوزرنیم عمومی کانال/گروه (مثل @mychannel) را ارسال کنید. ربات باید از قبل در آن ادمین باشد:",
    );
  });

  bot.action(/^admin:chat_menu:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const chatId = ctx.match[1];
    const chat = await ManagedChat.findOne({ chatId });
    if (!chat) return ctx.reply("کانال یا گروه یافت نشد.");

    await ctx.editMessageText(
      `مدیریت: ${chat.title}\nشناسه: ${chat.chatId}`,
      Markup.inlineKeyboard([
        [
          Markup.button.callback(
            "✉️ ارسال پیام جدید",
            `admin:chat_post:${chatId}`,
          ),
        ],
        [
          Markup.button.callback(
            "✏️ تغییر/ویرایش پیام",
            `admin:chat_edit_list:${chatId}`,
          ),
          Markup.button.callback(
            "🗑 حذف پیام",
            `admin:chat_del_list:${chatId}`,
          ),
        ],
        [Markup.button.callback("🔙 بازگشت", "admin:chats")],
      ]),
    );
  });

  bot.action(/^admin:chat_post:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "chat_post_text";
    session.draftData = { chatId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "متن پیام جدید برای ارسال در کانال/گروه را بفرستید (تگ‌های HTML مثل <b>متن</b> نیز پشتیبانی می‌شوند):",
    );
  });

  bot.action(/^admin:chat_edit_list:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const chatId = ctx.match[1];
    const posts = await ChannelPost.find({ chatId })
      .sort({ createdAt: -1 })
      .limit(8);

    const buttons = posts.map((p) => [
      Markup.button.callback(
        `پیام #${p.messageId}: ${p.text.replace(/<[^>]+>/g, "").slice(0, 28)}...`,
        `admin:edit_post:${p._id}`,
      ),
    ]);
    buttons.push([
      Markup.button.callback(
        "🔢 ورود دستی شناسه پیام",
        `admin:edit_post_manual:${chatId}`,
      ),
    ]);
    buttons.push([
      Markup.button.callback("🔙 بازگشت", `admin:chat_menu:${chatId}`),
    ]);

    await ctx.editMessageText(
      "پیام مورد نظر برای ویرایش را انتخاب کنید:",
      Markup.inlineKeyboard(buttons),
    );
  });

  bot.action(/^admin:edit_post:([a-f\d]{24})$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const post = await ChannelPost.findById(ctx.match[1]);
    if (!post) return ctx.reply("پیام یافت نشد.");

    session.state = "chat_edit_text";
    session.draftData = {
      chatId: post.chatId,
      messageId: post.messageId,
      postDbId: String(post._id),
    };
    await session.save();

    await ctx.reply(`متن جدید برای پیام #${post.messageId} را ارسال کنید:`);
  });

  bot.action(/^admin:edit_post_manual:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "chat_edit_manual_id";
    session.draftData = { chatId: ctx.match[1] };
    await session.save();

    await ctx.reply(
      "شناسه عددی پیام (Message ID) که می‌خواهید ویرایش شود را وارد کنید:",
    );
  });

  bot.action(/^admin:chat_del_list:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    const chatId = ctx.match[1];
    const posts = await ChannelPost.find({ chatId })
      .sort({ createdAt: -1 })
      .limit(8);

    const buttons = posts.map((p) => [
      Markup.button.callback(
        `🗑 #${p.messageId}: ${p.text.replace(/<[^>]+>/g, "").slice(0, 28)}...`,
        `admin:del_post:${p._id}`,
      ),
    ]);
    buttons.push([
      Markup.button.callback(
        "🔢 حذف با شناسه پیام",
        `admin:del_post_manual:${chatId}`,
      ),
    ]);
    buttons.push([
      Markup.button.callback("🔙 بازگشت", `admin:chat_menu:${chatId}`),
    ]);

    await ctx.editMessageText(
      "پیام مورد نظر برای حذف را انتخاب کنید:",
      Markup.inlineKeyboard(buttons),
    );
  });

  bot.action(/^admin:del_post:([a-f\d]{24})$/, async (ctx) => {
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return ctx.answerCbQuery();

    const post = await ChannelPost.findById(ctx.match[1]);
    if (!post) return ctx.answerCbQuery("یافت نشد.");

    try {
      await ctx.telegram.deleteMessage(post.chatId, post.messageId);
      await ChannelPost.findByIdAndDelete(post._id);
      await ctx.answerCbQuery("پیام حذف شد.");
      await ctx.editMessageText(
        `پیام #${post.messageId} با موفقیت حذف شد.`,
        Markup.inlineKeyboard([
          [
            Markup.button.callback(
              "🔙 بازگشت",
              `admin:chat_menu:${post.chatId}`,
            ),
          ],
        ]),
      );
    } catch (err) {
      await ctx.answerCbQuery("خطا در حذف پیام");
      await ctx.reply(`حذف پیام ناموفق بود: ${err.message}`);
    }
  });

  bot.action(/^admin:del_post_manual:(-?\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = await getSession(ctx.from.id);
    if (!session.isAuthenticated) return;

    session.state = "chat_del_manual_id";
    session.draftData = { chatId: ctx.match[1] };
    await session.save();

    await ctx.reply("شناسه عددی پیام (Message ID) برای حذف را وارد کنید:");
  });

  // پردازش ورودی‌های متنی ادمین
  bot.on("text", async (ctx, next) => {
    const text = ctx.message.text.trim();
    if (text.startsWith("/")) return next();

    const session = await getSession(ctx.from.id);
    if (session.state === "idle") return next();

    if (session.state === "awaiting_password") {
      if (text === env.adminPassword) {
        session.isAuthenticated = true;
        session.state = "idle";
        session.draftData = {};
        await session.save();
        return sendAdminPanel(ctx, false);
      }
      return ctx.reply(
        "رمز عبور اشتباه است. دوباره تلاش کنید یا /cancel بزنید.",
      );
    }

    if (!session.isAuthenticated) {
      session.state = "idle";
      await session.save();
      return next();
    }

    switch (session.state) {
      case "add_cat_details": {
        const parts = text.split("|").map((s) => s.trim());
        if (parts.length < 2) {
          return ctx.reply(
            "فرمت نامعتبر است. حداقل ایموجی و نام دسته را با | جدا کنید (مثال: 🚀 | توربو | حجمی):",
          );
        }
        const [emoji, name, typeText = "حجمی", description = ""] = parts;
        const isUnlimited = typeText.includes("نامحدود");

        try {
          const cat = await ConfigPlan.create({
            emoji: emoji || "⚡",
            name,
            isUnlimited,
            description,
            sortOrder: 99,
          });
          session.state = "idle";
          session.draftData = {};
          await session.save();

          return ctx.reply(
            `دسته‌بندی «${cat.emoji} ${cat.name}» با موفقیت اضافه شد.`,
            Markup.inlineKeyboard([
              [
                Markup.button.callback(
                  "💰 قیمت‌گذاری این دسته",
                  `admin:cat_detail:${cat._id}`,
                ),
              ],
              [Markup.button.callback("🔙 لیست دسته‌ها", "admin:cats")],
            ]),
          );
        } catch (err) {
          return ctx.reply(`خطا در ایجاد دسته: ${err.message}`);
        }
      }

      case "rename_cat": {
        const parts = text.split("|").map((s) => s.trim());
        const emoji = parts.length >= 2 ? parts[0] : undefined;
        const name = parts.length >= 2 ? parts[1] : parts[0];

        const update = { name };
        if (emoji) update.emoji = emoji;

        const cat = await ConfigPlan.findByIdAndUpdate(
          session.draftData.catId,
          { $set: update },
          { new: true },
        );
        session.state = "idle";
        session.draftData = {};
        await session.save();

        return ctx.reply(
          `دسته‌بندی به «${cat.emoji} ${cat.name}» تغییر یافت.`,
          Markup.inlineKeyboard([
            [
              Markup.button.callback(
                "🔙 بازگشت",
                `admin:cat_detail:${cat._id}`,
              ),
            ],
          ]),
        );
      }

      case "price_under10": {
        const val = Number(normalizeDigits(text).replace(/[,٬\s]/g, ""));
        if (Number.isNaN(val) || val < 0) {
          return ctx.reply(
            "لطفاً یک عدد معتبر به تومان وارد کنید (مثلاً 12000):",
          );
        }
        const { catId } = session.draftData;
        await ConfigPlan.findByIdAndUpdate(catId, {
          $set: { pricePerGbUnder10: val },
        });
        session.state = "idle";
        session.draftData = {};
        await session.save();

        return ctx.reply(
          `قیمت هر گیگ (زیر ۱۰ گیگ) روی ${formatPrice(val)} تومان تنظیم شد.`,
          Markup.inlineKeyboard([
            [
              Markup.button.callback(
                "🔙 بازگشت به دسته",
                `admin:cat_detail:${catId}`,
              ),
            ],
          ]),
        );
      }

      case "price_over10": {
        const val = Number(normalizeDigits(text).replace(/[,٬\s]/g, ""));
        if (Number.isNaN(val) || val < 0) {
          return ctx.reply(
            "لطفاً یک عدد معتبر به تومان وارد کنید (مثلاً 9000):",
          );
        }
        const { catId } = session.draftData;
        await ConfigPlan.findByIdAndUpdate(catId, {
          $set: { pricePerGbOver10: val },
        });
        session.state = "idle";
        session.draftData = {};
        await session.save();

        return ctx.reply(
          `قیمت هر گیگ (بالای ۱۰ گیگ) روی ${formatPrice(val)} تومان تنظیم شد.`,
          Markup.inlineKeyboard([
            [
              Markup.button.callback(
                "🔙 بازگشت به دسته",
                `admin:cat_detail:${catId}`,
              ),
            ],
          ]),
        );
      }

      case "price_fixed": {
        const val = Number(normalizeDigits(text).replace(/[,٬\s]/g, ""));
        if (Number.isNaN(val) || val < 0) {
          return ctx.reply("لطفاً یک عدد معتبر به تومان وارد کنید:");
        }
        const { catId } = session.draftData;
        await ConfigPlan.findByIdAndUpdate(catId, {
          $set: { fixedPrice: val },
        });
        session.state = "idle";
        session.draftData = {};
        await session.save();

        return ctx.reply(
          `قیمت ثابت نامحدود روی ${formatPrice(val)} تومان تنظیم شد.`,
          Markup.inlineKeyboard([
            [
              Markup.button.callback(
                "🔙 بازگشت به دسته",
                `admin:cat_detail:${catId}`,
              ),
            ],
          ]),
        );
      }

      case "desc_cat": {
        const description = text === "ندارد" ? "" : text;
        const cat = await ConfigPlan.findByIdAndUpdate(
          session.draftData.catId,
          { $set: { description } },
          { new: true },
        );
        session.state = "idle";
        session.draftData = {};
        await session.save();

        return ctx.reply(
          "توضیحات دسته‌بندی به‌روزرسانی شد.",
          Markup.inlineKeyboard([
            [
              Markup.button.callback(
                "🔙 بازگشت",
                `admin:cat_detail:${cat._id}`,
              ),
            ],
          ]),
        );
      }

      case "deliver_order_content": {
        const order = await Order.findById(session.draftData.orderId);
        if (!order || order.status !== "pending_review") {
          session.state = "idle";
          session.draftData = {};
          await session.save();
          return ctx.reply("سفارش یافت نشد یا قبلاً بررسی شده است.");
        }

        order.status = "approved";
        order.deliveredConfig = text;
        order.reviewedBy = ctx.from.id;
        await order.save();

        session.state = "idle";
        session.draftData = {};
        await session.save();

        try {
          await ctx.telegram.sendMessage(
            order.userId,
            formatDeliveredConfig(order),
            { parse_mode: "HTML" },
          );
          return ctx.reply(
            `سفارش ${order.orderCode} تایید شد و پیام/کانفیگ شما برای مشتری ارسال گردید.`,
          );
        } catch (err) {
          return ctx.reply(
            `سفارش تایید شد اما ارسال پیام به کاربر با خطا مواجه شد: ${err.message}`,
          );
        }
      }

      case "reject_reason": {
        const reason = text === "ندارد" ? "تایید نشد" : text;
        const order = await Order.findByIdAndUpdate(
          session.draftData.orderId,
          {
            $set: {
              status: "rejected",
              rejectReason: reason,
              reviewedBy: ctx.from.id,
            },
          },
          { new: true },
        );

        session.state = "idle";
        session.draftData = {};
        await session.save();

        if (order) {
          try {
            await ctx.telegram.sendMessage(
              order.userId,
              `سفارش ${order.orderCode} توسط مدیریت رد شد.\nعلت: ${reason}`,
            );
          } catch (_) {}
        }
        return ctx.reply("سفارش رد شد و به کاربر اطلاع داده شد.");
      }

      case "add_chat_manual": {
        try {
          const chatInfo = await ctx.telegram.getChat(text);
          const botMember = await ctx.telegram.getMe();
          const member = await ctx.telegram.getChatMember(
            chatInfo.id,
            botMember.id,
          );
          const isAdmin =
            member.status === "administrator" || member.status === "creator";

          if (!isAdmin) {
            return ctx.reply(
              "ربات در این کانال یا گروه ادمین نیست. لطفاً ابتدا ربات را ادمین کنید.",
            );
          }

          await ManagedChat.findOneAndUpdate(
            { chatId: String(chatInfo.id) },
            {
              chatId: String(chatInfo.id),
              title: chatInfo.title || chatInfo.username || String(chatInfo.id),
              username: chatInfo.username || "",
              type: chatInfo.type,
              isAdmin: true,
              canPostMessages: true,
              canEditMessages: true,
              canDeleteMessages: true,
            },
            { upsert: true, new: true },
          );

          session.state = "idle";
          session.draftData = {};
          await session.save();

          return ctx.reply(
            `کانال/گروه «${chatInfo.title || text}» با موفقیت ثبت شد.`,
          );
        } catch (err) {
          return ctx.reply(`خطا در بررسی کانال/گروه: ${err.message}`);
        }
      }

      case "chat_post_text": {
        const { chatId } = session.draftData;
        const chat = await ManagedChat.findOne({ chatId });
        try {
          const sent = await ctx.telegram.sendMessage(chatId, text, {
            parse_mode: "HTML",
          });
          await ChannelPost.create({
            chatId,
            chatTitle: chat ? chat.title : chatId,
            messageId: sent.message_id,
            text,
            postedBy: ctx.from.id,
          });
          session.state = "idle";
          session.draftData = {};
          await session.save();
          return ctx.reply(
            `پیام با موفقیت ارسال شد (شناسه پیام: ${sent.message_id}).`,
          );
        } catch (err) {
          return ctx.reply(`خطا در ارسال پیام: ${err.message}`);
        }
      }

      case "chat_edit_manual_id": {
        const msgId = Number(text);
        if (Number.isNaN(msgId) || msgId <= 0) {
          return ctx.reply("شناسه پیام نامعتبر است. یک عدد صحیح وارد کنید:");
        }
        session.draftData = { ...session.draftData, messageId: msgId };
        session.state = "chat_edit_text";
        await session.save();
        return ctx.reply(`متن جدید برای پیام #${msgId} را ارسال کنید:`);
      }

      case "chat_edit_text": {
        const { chatId, messageId, postDbId } = session.draftData;
        try {
          await ctx.telegram.editMessageText(
            chatId,
            messageId,
            undefined,
            text,
            {
              parse_mode: "HTML",
            },
          );
          if (postDbId) {
            await ChannelPost.findByIdAndUpdate(postDbId, { $set: { text } });
          }
          session.state = "idle";
          session.draftData = {};
          await session.save();
          return ctx.reply(`پیام #${messageId} با موفقیت ویرایش شد.`);
        } catch (err) {
          return ctx.reply(`خطا در ویرایش پیام: ${err.message}`);
        }
      }

      case "chat_del_manual_id": {
        const msgId = Number(text);
        if (Number.isNaN(msgId) || msgId <= 0) {
          return ctx.reply("شناسه پیام نامعتبر است. یک عدد صحیح وارد کنید:");
        }
        const { chatId } = session.draftData;
        try {
          await ctx.telegram.deleteMessage(chatId, msgId);
          await ChannelPost.deleteOne({ chatId, messageId: msgId });
          session.state = "idle";
          session.draftData = {};
          await session.save();
          return ctx.reply(`پیام #${msgId} با موفقیت حذف شد.`);
        } catch (err) {
          return ctx.reply(`خطا در حذف پیام: ${err.message}`);
        }
      }

      default:
        session.state = "idle";
        await session.save();
        return next();
    }
  });
}

module.exports = { registerAdminHandlers };
