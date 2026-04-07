require('dotenv').config();
const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const produk = require('./produk');
const app = express();
app.use(express.json());

const CONFIG = {
    user: process.env.DIGIFLAZZ_USER,
    key: process.env.DIGIFLAZZ_KEY,
    fonnte: process.env.FONNTE_TOKEN,
    admin: process.env.ADMIN
};
let transaksi = {};

async function kirimPesan(nomor, teks) {
    try {
        await axios.post('https://api.fonnte.com/send', {
            target: nomor.replace(/[^0-9]/g, ''), message: teks
        }, { headers: { 'Authorization': CONFIG.fonnte } });
    } catch (err) { console.log('Gagal kirim:', err.message); }
}

async function cekSaldo() {
    try {
        const sign = crypto.createHash('md5').update(CONFIG.user + CONFIG.key + 'depo').digest('hex');
        const res = await axios.post('https://api.digiflazz.com/v1/cek-saldo', { cmd:'deposit', username: CONFIG.user, sign });
        return res.data.data.deposit;
    } catch (err) { return 0; }
}

async function prosesTransaksi(kodeProduk, nomorTujuan, refId) {
    try {
        const sign = crypto.createHash('md5').update(CONFIG.user + CONFIG.key + refId).digest('hex');
        const res = await axios.post('https://api.digiflazz.com/v1/transaction', {
            username: CONFIG.user, buyer_sku_code: kodeProduk, customer_no: nomorTujuan, ref_id: refId, sign
        });
        return res.data.data;
    } catch (err) { return { status: 'Gagal', message: err.message }; }
}

function buatMenu() {
    return "🛒 *BOT PULSA MURAH* 👋\n\n📱 *PULSA*\npulsa5 → Rp6.500\npulsa10 → Rp12.000\npulsa25 → Rp26.500\ntsel5 → Rp6.000\ntsel10 → Rp11.500\n\n📶 *DATA*\ndata1 → Rp12.000\ndata3 → Rp27.000\n\n⚡ *PLN*\npln20 → Rp21.500\npln50 → Rp51.500\n\n🎮 *GAME*\nml86 → Rp22.000\nff50 → Rp8.000\n\n📝 *CARA ORDER:*\nKetik: *kode spasi nomor*\nContoh: *pulsa10 081234567890*\n\n📞 CS? Ketik *cs*";
}

app.post('/webhook', async (req, res) => {
    try {
        const data = req.body;
        const pengirim = data.sender || data.from;
        const teks = (data.message || '').toLowerCase().trim();
        if (!pengirim || !teks) return res.sendStatus(200);

        if (['menu', 'halo', 'hai'].includes(teks)) {
            await kirimPesan(pengirim, buatMenu());
        } else if (teks === 'saldo' && pengirim.includes(CONFIG.admin)) {
            const saldo = await cekSaldo();
            await kirimPesan(pengirim, "💰 Saldo: Rp" + saldo.toLocaleString('id-ID'));
        } else if (teks === 'cs') {
            await kirimPesan(pengirim, "📞 Hubungi: wa.me/" + CONFIG.admin);
            await kirimPesan(CONFIG.admin, "⚠️ Customer butuh CS: wa.me/" + pengirim);
        } else if (teks.includes(' ')) {
            const parts = teks.split(' ');
            const kode = parts[0];
            const tujuan = parts[1];
            if (!produk[kode]) { await kirimPesan(pengirim, "❌ Produk ga ada. Ketik *menu*"); return res.sendStatus(200); }
            if (!tujuan || tujuan.length < 8) { await kirimPesan(pengirim, "❌ Nomor salah. Contoh: " + kode + " 081234567890"); return res.sendStatus(200); }
            const item = produk[kode];
            const refId = 'TRX' + Date.now();
            await kirimPesan(pengirim, "🔄 Proses...\n" + item.nama + "\n" + tujuan + "\nRp" + item.harga.toLocaleString());
            const hasil = await prosesTransaksi(item.kode, tujuan, refId);
            transaksi[refId] = { produk: item.nama, tujuan, pengirim, status: hasil.status };
            if (hasil.status === 'Sukses') {
                await kirimPesan(pengirim, "✅ BERHASIL!\n" + item.nama + "\n" + tujuan + "\nSN: " + (hasil.sn||'-') + "\nRef: " + refId + "\n\nTerima kasih! 🙏");
            } else {
                await kirimPesan(pengirim, "❌ GAGAL\n" + (hasil.message||'Gangguan') + "\nRef: " + refId);
            }
            await kirimPesan(CONFIG.admin, "📊 " + pengirim + " | " + item.nama + " | " + hasil.status);
        } else {
            await kirimPesan(pengirim, "Halo! 👋 Ketik *menu*");

}
    } catch (err) { console.log('Error:', err.message); }
    res.sendStatus(200);
});

app.post('/callback', async (req, res) => {
    try {
        const data = req.body.data;
        if (transaksi[data.ref_id] && data.status === 'Sukses') {
            const trx = transaksi[data.ref_id];
            await kirimPesan(trx.pengirim, "✅ UPDATE SUKSES!\nSN: " + data.sn + "\nRef: " + data.ref_id);
        }
    } catch (err) { console.log(err.message); }
    res.sendStatus(200);
});

app.get('/', (req, res) => res.send("✅ Bot Aktif!"));

setInterval(() => console.log('✅ Jalan:', new Date().toLocaleString('id-ID')), 300000);
app.listen(process.env.PORT || 3000, () => console.log('🤖 BOT AKTIF!'));
