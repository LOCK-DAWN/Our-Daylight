// Our Daylight — servidor (Express + SQLite + uploads em disco)
const express = require('express');
const multer = require('multer');
const { DatabaseSync } = require('node:sqlite');   // SQLite embutido no Node (22.13+)
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

try { process.loadEnvFile?.(); } catch {}            // carrega .env (Node 20.12+)
const PASS = process.env.ADMIN_PASSWORD;
if (!PASS) { console.error('Defina ADMIN_PASSWORD (veja .env.example).'); process.exit(1); }
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOADS = path.join(DATA, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const db = new DatabaseSync(path.join(DATA, 'daylight.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('CREATE TABLE IF NOT EXISTS docs(col TEXT, id TEXT, json TEXT, PRIMARY KEY(col, id))');
const COLS = new Set(['config', 'photos', 'messages']);

// ---------- autenticação ----------
const sha = s => crypto.createHash('sha256').update(s).digest();
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const exp = Date.now() + 30 * 864e5; return `${exp}.${sign(String(exp))}`; };
function isAdmin(req) {
  const m = /(?:^|;\s*)sess=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  return !!sig && +exp > Date.now() && crypto.timingSafeEqual(sha(sig), sha(sign(exp)));
}
const needAdmin = (req, res, next) => isAdmin(req) ? next() : res.status(401).json({ error: 'Não autorizado' });
const tries = new Map();
function limited(ip) {
  const now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < 15 * 60e3);
  tries.set(ip, t); return t.length >= 10;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' }); next(); });

app.post('/api/login', (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const ok = typeof req.body?.password === 'string' && crypto.timingSafeEqual(sha(req.body.password), sha(PASS));
  if (!ok) { tries.get(req.ip).push(Date.now()); return res.status(401).json({ error: 'Senha incorreta' }); }
  const secure = req.secure ? '; Secure' : '';
  res.set('Set-Cookie', `sess=${makeToken()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${secure}`);
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { res.set('Set-Cookie', 'sess=; HttpOnly; Path=/; Max-Age=0'); res.json({ ok: true }); });
app.get('/api/me', (req, res) => res.json({ admin: isAdmin(req) }));

// ---------- dados ----------
app.get('/api/state', (req, res) => {
  const out = { config: {}, photos: {}, messages: {} };
  for (const r of db.prepare('SELECT col,id,json FROM docs').all()) out[r.col][r.id] = JSON.parse(r.json);
  res.json(out);
});
const validDoc = (req, res, next) =>
  COLS.has(req.params.col) && /^[\w-]{1,64}$/.test(req.params.id) ? next() : res.status(400).json({ error: 'Documento inválido' });
const get = (c, i) => { const r = db.prepare('SELECT json FROM docs WHERE col=? AND id=?').get(c, i); return r && JSON.parse(r.json); };
const put = (c, i, d) => db.prepare('INSERT INTO docs(col,id,json) VALUES(?,?,?) ON CONFLICT(col,id) DO UPDATE SET json=excluded.json').run(c, i, JSON.stringify(d));

app.put('/api/doc/:col/:id', needAdmin, validDoc, (req, res) => { put(req.params.col, req.params.id, req.body); res.json({ ok: true }); });
app.patch('/api/doc/:col/:id', needAdmin, validDoc, (req, res) => {
  const d = { ...(get(req.params.col, req.params.id) || {}), ...req.body }; put(req.params.col, req.params.id, d); res.json(d);
});
app.delete('/api/doc/:col/:id', needAdmin, validDoc, (req, res) => {
  db.prepare('DELETE FROM docs WHERE col=? AND id=?').run(req.params.col, req.params.id); res.json({ ok: true });
});

// ---------- uploads ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };
const upload = multer({
  limits: { fileSize: 300 * 1024 * 1024 },
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[f.mimetype]),
  }),
  fileFilter: (req, f, cb) => cb(EXT[f.mimetype] ? null : new Error('Tipo de arquivo não suportado'), !!EXT[f.mimetype]),
});
app.post('/api/upload', needAdmin, upload.single('file'), (req, res) => res.json({ id: req.file.filename }));
app.delete('/api/upload/:id', needAdmin, (req, res) => {
  if (!/^[a-f0-9]{24}\.\w{3,4}$/.test(req.params.id)) return res.status(400).json({ error: 'id inválido' });
  fs.rm(path.join(UPLOADS, req.params.id), { force: true }, () => res.json({ ok: true }));
});
app.get('/_blob/:id', (req, res) => {
  if (!/^[a-f0-9]{24}\.\w{3,4}$/.test(req.params.id)) return res.sendStatus(404);
  res.sendFile(path.join(UPLOADS, req.params.id), { maxAge: '365d', immutable: true }, e => { if (e && !res.headersSent) res.sendStatus(404); });
});

app.use(express.static(path.join(__dirname, 'public')));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 400).json({ error: err.message || 'Erro' }); });
app.listen(process.env.PORT || 3000, () => console.log(`Our Daylight em http://localhost:${process.env.PORT || 3000}`));
