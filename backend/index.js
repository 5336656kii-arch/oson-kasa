const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');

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

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
