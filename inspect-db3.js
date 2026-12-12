const Database = require('better-sqlite3');
const db = new Database('C:\\Users\\hamad\\.context-mode\\projects\\ed2e395ba7628496\\context.db', { readonly: true });

console.log('=== META ===');
const meta = db.prepare('SELECT * FROM meta').all();
meta.forEach(m => console.log(m.key, ':', m.value));

console.log('\n=== EVENTS (limited) ===');
const events = db.prepare('SELECT seq, session_id, worktree, agent, kind, tool, key, path, ok, exit_code, bytes, created_at, accessed_at FROM events ORDER BY seq').all();
events.forEach(e => console.log(JSON.stringify(e)));

console.log('\n=== CHUNKS_CONFIG ===');
const cc = db.prepare('SELECT * FROM chunks_config').all();
cc.forEach(c => console.log(c));

console.log('\n=== CHUNKS_TRI_CONFIG ===');
const ctc = db.prepare('SELECT * FROM chunks_tri_config').all();
ctc.forEach(c => console.log(c));

console.log('\n=== LINE_UNITS_CONFIG ===');
const luc = db.prepare('SELECT * FROM line_units_config').all();
luc.forEach(c => console.log(c));