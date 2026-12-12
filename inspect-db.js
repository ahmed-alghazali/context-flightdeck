const Database = require('better-sqlite3');
const db = new Database('C:\\Users\\hamad\\.context-mode\\projects\\ed2e395ba7628496\\context.db', { readonly: true });
console.log('Tables:');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
tables.forEach(t => console.log(' -', t.name));
tables.forEach(t => {
  console.log('\nTable:', t.name);
  const cols = db.prepare('PRAGMA table_info(' + t.name + ')').all();
  cols.forEach(c => console.log('  ', c.name, c.type, c.notnull ? 'NOT NULL' : '', c.pk ? 'PK' : ''));
  const count = db.prepare('SELECT COUNT(*) as c FROM ' + t.name).get();
  console.log('  Rows:', count.c);
});