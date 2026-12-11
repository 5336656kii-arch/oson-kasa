const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const net = require('net');
const os = require('os');
const { exec } = require('child_process');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' })); // For base64 images

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const JWT_SECRET = 'super-secret-key-osonkassa-2026';

// Initialize tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    password TEXT,
    shop_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT,
    category TEXT,
    price INTEGER,
    stock INTEGER,
    code TEXT,
    image TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    customer TEXT,
    amount INTEGER,
    status TEXT,
    time TEXT,
    method TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS debtors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT,
    phone TEXT,
    amount INTEGER,
    date TEXT,
    over BOOLEAN,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    title TEXT,
    amount INTEGER,
    category TEXT,
    date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    name TEXT,
    role TEXT,
    phone TEXT,
    image TEXT,
    status TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

// Middleware for Auth
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (token == null) return res.status(401).json({ error: 'Token kiritilmagan' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Yaroqsiz token' });
    req.user = user;
    next();
  });
};

// --- AUTH API ---
app.post('/api/auth/register', (req, res) => {
  const { email, password, shop_name } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email va parol kerak' });

  const hashedPassword = bcrypt.hashSync(password, 10);
  const userId = Date.now().toString(); // simple ID

  db.run('INSERT INTO users (id, email, password, shop_name) VALUES (?, ?, ?, ?)', [userId, email, hashedPassword, shop_name || ''], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'Bu email allaqachon mavjud' });
      return res.status(500).json({ error: err.message });
    }
    const token = jwt.sign({ id: userId, email }, JWT_SECRET);
    res.json({ user: { id: userId, email, shop_name }, token, session: { access_token: token, user: { id: userId, email } } });
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(400).json({ error: "Email yoki parol noto'g'ri" });

    if (!bcrypt.compareSync(password, user.password)) {
      return res.status(400).json({ error: "Email yoki parol noto'g'ri" });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET);
    res.json({ user: { id: user.id, email: user.email, shop_name: user.shop_name }, token, session: { access_token: token, user: { id: user.id, email: user.email } } });
  });
});

app.get('/api/auth/user', authenticateToken, (req, res) => {
  db.get('SELECT id, email, shop_name FROM users WHERE id = ?', [req.user.id], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ user });
  });
});

app.get('/api/users', authenticateToken, (req, res) => {
  db.all('SELECT id, email, shop_name, created_at FROM users ORDER BY created_at DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.put('/api/users/:id', authenticateToken, (req, res) => {
  const { email, shop_name } = req.body;
  db.run('UPDATE users SET email = ?, shop_name = ? WHERE id = ?', [email, shop_name, req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.delete('/api/users/:id', authenticateToken, (req, res) => {
  db.run('DELETE FROM users WHERE id = ?', [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// --- GENERIC CRUD HELPER ---
const createCrudRoutes = (tableName) => {
  app.get(`/api/${tableName}`, authenticateToken, (req, res) => {
    db.all(`SELECT * FROM ${tableName} WHERE user_id = ? ORDER BY id DESC`, [req.user.id], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  app.post(`/api/${tableName}`, authenticateToken, (req, res) => {
    const data = { ...req.body, user_id: req.user.id };
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(',');
    
    db.run(`INSERT INTO ${tableName} (${keys.join(',')}) VALUES (${placeholders})`, values, function(err) {
      if (err) return res.status(500).json({ error: err.message });
      db.get(`SELECT * FROM ${tableName} WHERE id = ?`, [this.lastID], (err, row) => {
        res.json(row);
      });
    });
  });

  app.put(`/api/${tableName}/:id`, authenticateToken, (req, res) => {
    const data = req.body;
    delete data.id; // avoid updating id
    delete data.user_id; // avoid updating user_id
    delete data.created_at; // avoid updating created_at

    const keys = Object.keys(data);
    const values = Object.values(data);
    
    if (keys.length === 0) return res.json({ success: true });

    const setQuery = keys.map(k => `${k} = ?`).join(', ');
    values.push(req.params.id);
    values.push(req.user.id);

    db.run(`UPDATE ${tableName} SET ${setQuery} WHERE id = ? AND user_id = ?`, values, function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });

  app.delete(`/api/${tableName}/:id`, authenticateToken, (req, res) => {
    db.run(`DELETE FROM ${tableName} WHERE id = ? AND user_id = ?`, [req.params.id, req.user.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
};

createCrudRoutes('products');
createCrudRoutes('transactions');
createCrudRoutes('debtors');
createCrudRoutes('expenses');
createCrudRoutes('staff');

// --- WI-FI / LAN DEVICE DISCOVERY & THERMAL PRINT BRIDGE ---
const probeTcpPort = (ip, port, timeoutMs = 350) =>
  new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, ip);
  });

const getLocalSubnets = () => {
  const interfaces = os.networkInterfaces();
  const subnets = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const parts = iface.address.split('.');
        if (parts.length === 4) {
          subnets.push({
            interfaceName: name,
            localIp: iface.address,
            prefix: parts.slice(0, 3).join('.'),
          });
        }
      }
    }
  }
  return subnets;
};

const getWindowsPrinters = () =>
  new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    exec(
      'powershell -NoProfile -Command "Get-Printer | Select-Object Name, PortName, DriverName, PrinterStatus | ConvertTo-Json -Compress"',
      { timeout: 3000 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          const parsed = JSON.parse(stdout.trim());
          const list = Array.isArray(parsed) ? parsed : [parsed];
          resolve(
            list.map((p) => {
              const portStr = String(p.PortName || '');
              const ipMatch = portStr.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
              return {
                id: 'win-' + String(p.Name || '').replace(/\s+/g, '_'),
                name: p.Name || 'Windows Printer',
                ip: ipMatch ? ipMatch[1] : null,
                port: ipMatch ? 9100 : null,
                portName: portStr,
                driver: p.DriverName || '',
                type: ipMatch || portStr.toLowerCase().includes('wsd') ? 'wifi' : 'system',
                source: 'Windows',
              };
            })
          );
        } catch {
          resolve([]);
        }
      }
    );
  });

app.get('/api/devices/scan', async (req, res) => {
  try {
    const subnets = getLocalSubnets();
    const networkDevices = [];
    const targetPorts = [9100, 631];

    // Scan local Wi-Fi / LAN subnets in batches
    for (const netInfo of subnets.slice(0, 2)) {
      const batchSize = 40;
      for (let start = 1; start <= 254; start += batchSize) {
        const checks = [];
        for (let host = start; host < start + batchSize && host <= 254; host++) {
          const ip = `${netInfo.prefix}.${host}`;
          for (const port of targetPorts) {
            checks.push(
              probeTcpPort(ip, port, 300).then((isOpen) => {
                if (isOpen) {
                  networkDevices.push({
                    id: `wifi-${ip}-${port}`,
                    name: port === 9100 ? `Wi-Fi Termoprinter (${ip})` : `Wi-Fi IPP Printer (${ip})`,
                    ip,
                    port,
                    type: 'wifi',
                    interfaceName: netInfo.interfaceName,
                    source: 'Wi-Fi LAN',
                  });
                }
              })
            );
          }
        }
        await Promise.all(checks);
      }
    }

    const winPrinters = await getWindowsPrinters();
    res.json({
      ok: true,
      subnets,
      devices: [...networkDevices, ...winPrinters],
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message, devices: [] });
  }
});

app.post('/api/devices/test-tcp', async (req, res) => {
  const { ip, port = 9100 } = req.body || {};
  if (!ip) return res.status(400).json({ ok: false, error: 'IP manzil kiritilmadi' });
  const open = await probeTcpPort(String(ip).trim(), Number(port) || 9100, 1500);
  res.json({ ok: open, ip, port: Number(port) || 9100 });
});

const sendRawTcp = (ip, port, payloadBuffer) =>
  new Promise((resolve, reject) => {
    const socket = new net.Socket();
    socket.setTimeout(3000);
    socket.connect(Number(port) || 9100, String(ip).trim(), () => {
      socket.write(payloadBuffer, () => {
        socket.end();
        resolve(true);
      });
    });
    socket.once('timeout', () => {
      socket.destroy();
      reject(new Error("Printer javob bermadi (Timeout)"));
    });
    socket.once('error', (err) => {
      socket.destroy();
      reject(err);
    });
  });

app.post('/api/print/receipt', async (req, res) => {
  try {
    const { ip, port = 9100, receipt, shopName = 'iComp', phone = '', footerText = 'Xaridingiz uchun rahmat!' } = req.body || {};
    if (!ip || !receipt) return res.status(400).json({ ok: false, error: 'IP va chek ma\'lumoti kerak' });

    const lines = [
      '\x1B\x40', // ESC @ Initialize
      '\x1B\x61\x01', // Center align
      '\x1B\x45\x01', // Bold ON
      `${shopName}\n`,
      '\x1B\x45\x00', // Bold OFF
      phone ? `Tel: ${phone}\n` : '',
      `Chek: #${String(receipt.id || '').slice(-6)}\n`,
      `Sana: ${receipt.date || new Date().toLocaleDateString('uz-UZ')} ${receipt.time || ''}\n`,
      '--------------------------------\n',
      '\x1B\x61\x00', // Left align
    ];

    for (const item of receipt.items || []) {
      const qtyPrice = `${item.quantity} x ${Number(item.price || 0).toLocaleString('uz-UZ')}`;
      const rowTotal = (Number(item.quantity || 1) * Number(item.price || 0)).toLocaleString('uz-UZ');
      lines.push(`${item.name}\n`);
      lines.push(`  ${qtyPrice} = ${rowTotal}\n`);
    }

    lines.push('--------------------------------\n');
    lines.push('\x1B\x45\x01');
    lines.push(`JAMI: ${Number(receipt.total || 0).toLocaleString('uz-UZ')} so'm\n`);
    lines.push('\x1B\x45\x00');
    lines.push(`To'lov: ${receipt.method || 'Naqd'}\n`);
    lines.push('--------------------------------\n');
    lines.push('\x1B\x61\x01');
    lines.push(`${footerText}\n`);
    lines.push('iComp POS\n\n\n\n');
    lines.push('\x1D\x56\x42\x00'); // GS V 66 0 Partial cut

    await sendRawTcp(ip, port, Buffer.from(lines.join(''), 'utf8'));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/print/barcode', async (req, res) => {
  try {
    const { ip, port = 9100, item, shopName = 'iComp', labelSize = '58x40mm' } = req.body || {};
    if (!ip || !item) return res.status(400).json({ ok: false, error: 'IP va mahsulot kerak' });

    const sizeCmd = labelSize === '40x30mm' ? 'SIZE 40 mm,30 mm' : 'SIZE 58 mm,40 mm';
    const cleanName = String(item.name || 'Mahsulot').slice(0, 24);
    const cleanCode = String(item.code || '200000000001');
    const cleanPrice = `${Number(item.price || 0).toLocaleString('uz-UZ')} so'm`;

    const tspl = [
      sizeCmd,
      'GAP 2 mm,0 mm',
      'DIRECTION 1',
      'CLS',
      `TEXT 20,15,"2",0,1,1,"${shopName}"`,
      `TEXT 20,45,"2",0,1,1,"${cleanName}"`,
      `TEXT 20,75,"3",0,1,1,"${cleanPrice}"`,
      `BARCODE 20,115,"128",65,1,0,2,2,"${cleanCode}"`,
      `PRINT ${Math.max(1, Math.min(Number(item.copies) || 1, 50))},1`,
      '',
    ].join('\r\n');

    await sendRawTcp(ip, port, Buffer.from(tspl, 'utf8'));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
