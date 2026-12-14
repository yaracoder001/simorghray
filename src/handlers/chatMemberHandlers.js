const ManagedChat = require('../models/ManagedChat');

function registerChatMemberHandlers(bot) {
  // ردیابی خودکار افزودن یا ادمین شدن ربات در کانال‌ها و گروه‌ها
  bot.on('my_chat_member', async (ctx) => {
    try {
      const update = ctx.myChatMember;
      if (!update || !update.chat) return;

      const { chat, new_chat_member: member } = update;
      if (!['channel', 'group', 'supergroup'].includes(chat.type)) return;

      const status = member.status;
      const isAdmin = status === 'administrator' || status === 'creator';

      if (status === 'left' || status === 'kicked') {
        await ManagedChat.deleteOne({ chatId: String(chat.id) });
        return;
      }

      await ManagedChat.findOneAndUpdate(
        { chatId: String(chat.id) },
        {
          chatId: String(chat.id),
          title: chat.title || chat.username || String(chat.id),
          username: chat.username || '',
          type: chat.type,
          isAdmin,
          canPostMessages:
            chat.type === 'channel'
              ? Boolean(member.can_post_messages)
              : isAdmin,
          canEditMessages:
            chat.type === 'channel'
              ? Boolean(member.can_edit_messages)
              : isAdmin,
          canDeleteMessages:
            chat.type === 'channel'
              ? Boolean(member.can_delete_messages)
              : isAdmin,
        },
        { upsert: true, new: true }
      );
    } catch (err) {
      console.error('Error in my_chat_member handler:', err.message);
    }
  });
}

module.exports = { registerChatMemberHandlers };
