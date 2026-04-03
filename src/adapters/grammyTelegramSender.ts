// ============================================================================
// Grammy-based Telegram sender adapter.
// Wraps grammy's bot.api for sending messages and photos.
// ============================================================================

import type { Api } from 'grammy';
import { type InlineKeyboard, InputFile } from 'grammy';
import type { ITelegramSender } from '../ports/index.js';

export class GrammyTelegramSender implements ITelegramSender {
    private api: Api;

    constructor(api: Api) {
        this.api = api;
    }

    async sendMessage(
        chatId: number,
        text: string,
        keyboard?: InlineKeyboard,
    ): Promise<number> {
        const msg = await this.api.sendMessage(chatId, text, {
            parse_mode: 'Markdown',
            reply_markup: keyboard,
        });
        return msg.message_id;
    }

    async sendPhoto(
        chatId: number,
        photo: Buffer,
        caption?: string,
    ): Promise<number> {
        const msg = await this.api.sendPhoto(
            chatId,
            new InputFile(photo, 'qrcode.png'),
            {
                caption,
                parse_mode: 'Markdown',
            },
        );
        return msg.message_id;
    }

    async deleteMessage(chatId: number, messageId: number): Promise<void> {
        await this.api.deleteMessage(chatId, messageId);
    }
}
