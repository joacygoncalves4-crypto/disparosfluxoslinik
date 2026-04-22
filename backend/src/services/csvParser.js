const { parse } = require('csv-parse/sync');
const fs = require('fs');

function normalizeNumber(num) {
  // Remove tudo que não for dígito
  let n = String(num).replace(/\D/g, '');
  // Remove zeros a esquerda acidentais mas mantém estrutura
  if (!n) return null;
  // Adiciona DDI 55 (Brasil) se não começar com código de país
  if (n.length === 10 || n.length === 11) {
    n = '55' + n;
  }
  // Garante pelo menos 12 dígitos (DDI + DDD + número)
  if (n.length < 12) return null;
  return n;
}

function parseCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  });

  const leads = [];
  for (const row of records) {
    // Aceita coluna "numero", "Numero", "NUMERO", "phone", "telefone", "celular"
    const rawNum =
      row.numero || row.Numero || row.NUMERO ||
      row.phone || row.Phone || row.PHONE ||
      row.telefone || row.Telefone ||
      row.celular || row.Celular || '';

    const numero = normalizeNumber(rawNum);
    if (!numero) continue;

    const nome =
      row.nome || row.Nome || row.NOME ||
      row.name || row.Name || '' ;

    leads.push({ numero, nome: nome || null });
  }

  return leads;
}

module.exports = { parseCsv, normalizeNumber };
