// Gera a pasta docs/ (site estático) a partir do que você cadastrou no painel local.
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
try { process.loadEnvFile?.(); } catch {}
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const OUT = path.join(__dirname, 'docs');
if (!fs.existsSync(path.join(DATA, 'daylight.db'))) { console.error('Nenhum dado em ' + DATA + '. Use o painel local primeiro.'); process.exit(1); }

const db = new DatabaseSync(path.join(DATA, 'daylight.db'));
const state = { config: {}, photos: {}, messages: {} };
for (const r of db.prepare('SELECT col,id,json FROM docs').all()) state[r.col][r.id] = JSON.parse(r.json);
for (const [id, p] of Object.entries(state.photos)) if (p.hidden) delete state.photos[id];           // fotos ocultas não vão
for (const [id, m] of Object.entries(state.messages)) if (!state.photos[m.photo]) delete state.messages[id];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'media'), { recursive: true });
const files = new Set([...Object.values(state.photos).map(p => p.asset), state.config.main?.music].filter(Boolean));
let bytes = 0, missing = 0, big = [];
for (const f of files) {
  const src = path.join(DATA, 'uploads', f);
  if (!fs.existsSync(src)) { missing++; continue; }
  const size = fs.statSync(src).size; bytes += size; if (size > 95 * 1024 * 1024) big.push(f);
  fs.copyFileSync(src, path.join(OUT, 'media', f));
}
fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify(state));
fs.copyFileSync(path.join(__dirname, 'public', 'index.html'), path.join(OUT, 'index.html'));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`docs/ gerada: ${Object.keys(state.photos).length} itens, ${(bytes / 1048576).toFixed(0)} MB de mídia.`);
if (missing) console.log(`Aviso: ${missing} arquivo(s) não encontrados em data/uploads.`);
if (big.length) console.log('ATENÇÃO: arquivos acima de 100 MB (o GitHub recusa):', big.join(', '));
if (bytes > 900 * 1048576) console.log('ATENÇÃO: mais de ~900 MB; o limite recomendado do GitHub Pages é 1 GB.');
