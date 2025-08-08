const { default: makeWASocket, useMultiFileAuthState, downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const qrcode = require('qrcode-terminal');

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');

    const sock = makeWASocket({
        printQRInTerminal: false,
        auth: state,
        browser: ['Ubuntu', 'Chrome', '120.0.6099.76']
    });

    // Tampilkan QR Code
    sock.ev.on('connection.update', (update) => {
        const { qr, connection } = update;

        if (qr) {
            console.log('🔷 [QR] SCAN QR CODE DI BAWAH:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'open') {
            console.log('✅ Koneksi berhasil! Bot siap digunakan!');
        }
    });

    // Simpan session
    sock.ev.on('creds.update', saveCreds);

    // Tangani pesan masuk
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' && type !== 'append') return;

        const msg = messages[0];

        // Cegah error: msg.message null
        if (!msg.message) {
            console.log('⚠️  [INFO] Pesan tanpa konten. Dilewati.\n');
            return;
        }

        const remoteJid = msg.key.remoteJid;

        // Ambil teks
        const text = msg.message.conversation 
            || msg.message.extendedTextMessage?.text 
            || '';

        // Debug: tampilkan caption
        console.log('💬 [INFO] Caption mentah:', `'${text}'`);
        console.log('🔍 [INFO] Panjang teks:', text.length);

        // Deteksi media
        const isImage = msg.message.imageMessage;
        const isVideo = msg.message.videoMessage;

        console.log('🖼️  [INFO] Gambar?:', !!isImage);
        console.log('🎥 [INFO] Video?:', !!isVideo);

        // Hanya proses jika ada media + caption !sticker
        if ((isImage || isVideo) && text.trim() === '!sticker') {
            console.log('🚀 [INFO] Membuat stiker dari media...');

            try {
                const mediaType = isImage ? 'image' : 'video';
                const stream = await downloadContentFromMessage(
                    isImage ? msg.message.imageMessage : msg.message.videoMessage,
                    mediaType
                );

                let buffer = Buffer.from([]);
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }

                console.log(`✅ [SUCCESS] ${mediaType.toUpperCase()} berhasil dimuat. Ukuran: ${buffer.length} bytes`);

                // Cek ukuran file
                if (buffer.length > 1_000_000) {
                    console.log('❌ [ERROR] File >1MB. Gagal.');
                    await sock.sendMessage(remoteJid, {
                        text: '❌ File terlalu besar! Maks 1MB.'
                    });
                    return;
                }

                // Kirim sebagai stiker
                await sock.sendMessage(remoteJid, {
                    sticker: buffer
                });

                console.log('🎉 [STICKER] Stiker berhasil dikirim!\n');

            } catch (error) {
                console.error('💥 [FATAL] Gagal kirim stiker:', error.message || error);
                await sock.sendMessage(remoteJid, {
                    text: '❌ Gagal buat stiker. Coba gambar lebih kecil.'
                });
            }
        } else {
            console.log('⏭️  [INFO] Tidak memenuhi syarat untuk stiker.\n');
        }
    });
}

startBot();