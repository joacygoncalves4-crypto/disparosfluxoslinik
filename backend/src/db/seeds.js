require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const db = require('./database');

// Seed de instâncias de exemplo
const insertInstance = db.prepare(`
  INSERT OR IGNORE INTO instances (name, base_url, api_key, instance_name)
  VALUES (?, ?, ?, ?)
`);

insertInstance.run(
  'Instância Principal',
  'http://localhost:8080',
  'minha-api-key-aqui',
  'instance1'
);

insertInstance.run(
  'Instância Backup',
  'http://localhost:8080',
  'minha-api-key-aqui',
  'instance2'
);

console.log('Seeds aplicados com sucesso.');
process.exit(0);
