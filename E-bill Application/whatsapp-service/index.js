const { Client, LocalAuth } = require('whatsapp-web.js');
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const bodyParser = require('body-parser');
const qrcode = require('qrcode-terminal');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: { origin: "*" }
});

app.use(cors());
app.use(bodyParser.json());

const PORT = 3001;
let clientStatus = 'DISCONNECTED';
let lastQR = '';

const client = new Client({
    authStrategy: new LocalAuth({
        dataPath: './.wwebjs_auth'
    }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    lastQR = qr;
    clientStatus = 'QR_RECEIVED';
    console.log('QR RECEIVED', qr);
    qrcode.generate(qr, { small: true });
    io.emit('qr', qr);
    io.emit('status', clientStatus);
});

client.on('ready', () => {
    clientStatus = 'CONNECTED';
    lastQR = '';
    console.log('Client is ready!');
    io.emit('status', clientStatus);
});

client.on('authenticated', () => {
    console.log('AUTHENTICATED');
});

client.on('auth_failure', msg => {
    console.error('AUTHENTICATION FAILURE', msg);
    clientStatus = 'DISCONNECTED';
    io.emit('status', clientStatus);
});

client.on('disconnected', (reason) => {
    console.log('Client was logged out', reason);
    clientStatus = 'DISCONNECTED';
    io.emit('status', clientStatus);
    client.initialize(); // Re-initialize to get a new QR
});

client.initialize();

// API Endpoints
app.get('/status', (req, res) => {
    res.json({ status: clientStatus, qr: lastQR });
});

app.post('/send-bulk', async (req, res) => {
    const { recipients, message, templateId } = req.body;

    if (clientStatus !== 'CONNECTED') {
        return res.status(400).json({ error: 'WhatsApp is not connected' });
    }

    res.json({ message: 'Broadcast started', total: recipients.length });

    // Background sending with rate limiting
    for (let i = 0; i < recipients.length; i++) {
        const recipient = recipients[i];
        let finalizedMessage = message;
        
        // Personalization
        if (recipient.name) {
            finalizedMessage = finalizedMessage.replace(/{name}/g, recipient.name);
        }

        try {
            let number = recipient.phone.replace(/\D/g, '');
            
            // Auto-prepend Indian country code (91) if it's a 10-digit number
            if (number.length === 10) {
                number = '91' + number;
            }

            // More robust JID resolution
            const numberDetails = await client.getNumberId(number);
            const chatId = numberDetails ? numberDetails._serialized : `${number}@c.us`;
            
            console.log(`Sending to ${chatId}...`);
            await client.sendMessage(chatId, finalizedMessage);
            console.log(`Sent to ${recipient.name} (${recipient.phone})`);
            
            io.emit('broadcast-progress', {
                index: i,
                total: recipients.length,
                currentName: recipient.name,
                status: 'SENT'
            });

            // Random delay between 2-5 seconds to prevent bans
            const delay = Math.floor(Math.random() * 3000) + 2000;
            await new Promise(resolve => setTimeout(resolve, delay));
            
        } catch (error) {
            console.error(`Failed to send to ${recipient.phone}:`, error);
            io.emit('broadcast-progress', {
                index: i,
                total: recipients.length,
                currentName: recipient.name,
                status: 'FAILED',
                error: error.message
            });
        }
    }

    io.emit('broadcast-done', { total: recipients.length });
});

server.listen(PORT, () => {
    console.log(`WhatsApp Service listening on port ${PORT}`);
});
