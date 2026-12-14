type BackupRow = Record<string, unknown>;

export type CompanyBackup = {
  company_id: string;
  created_at: string;
  version?: number;
  tables: Record<string, BackupRow[]>;
  account_access?: BackupRow[];
};

type ColumnType = 'boolean' | 'numeric' | 'text' | 'jsonb';

function valueType(value: unknown): ColumnType {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'numeric';
  if (typeof value === 'string') return 'text';
  return 'jsonb';
}

function identifier(name: string) {
  return '"' + name.replace(/"/g, '""') + '"';
}

function literal(value: string) {
  return "E'" + value.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
}

function columnValue(value: unknown, type: ColumnType) {
  if (value === null || value === undefined) return 'NULL';
  if (type === 'jsonb') return literal(JSON.stringify(value)) + '::jsonb';
  if (typeof value === 'string') return literal(value);
  return String(value);
}

export function companyBackupSql(backup: CompanyBackup, companyId: string) {
  if (backup.company_id !== companyId || !/^[a-f\d-]{36}$/i.test(companyId) || !backup.tables) {
    throw new Error('Invalid company backup');
  }
  const createdAt = new Date(backup.created_at).toISOString();
  const schema = identifier('castello_backup_' + companyId.replace(/-/g, '').slice(0, 12) + '_' + createdAt.replace(/\D/g, ''));
  const tables: Record<string, BackupRow[]> = {
    ...backup.tables,
    backup_info: [{ company_id: companyId, created_at: createdAt, version: backup.version ?? 1 }],
    ...(backup.account_access ? { account_access: backup.account_access } : {}),
  };

  const statements = [
    '-- Castello ERP | Backup de dados da empresa',
    '-- Importa os registos para um esquema separado para consulta e recuperação assistida.',
    '-- Utilize uma base de dados de recuperação com acesso restrito.',
    'BEGIN;',
    'CREATE SCHEMA ' + schema + ';',
    'REVOKE ALL ON SCHEMA ' + schema + ' FROM PUBLIC;',
  ];

  for (const [table, rows] of Object.entries(tables)) {
    const columns = new Map<string, ColumnType | null>();
    for (const row of rows) {
      for (const [key, value] of Object.entries(row)) {
        const previous = columns.get(key);
        const current = value === null ? null : valueType(value);
        columns.set(key, previous && current && previous !== current ? 'jsonb' : previous ?? current);
      }
    }
    const fields = [...columns].map(([key, type]) => ({ key, type: type ?? 'text' as ColumnType }));
    if (!fields.length) continue;
    const target = schema + '.' + identifier(table);
    const definitions = fields.map(({ key, type }) => identifier(key) + ' ' + type);
    statements.push('\nCREATE TABLE ' + target + ' (' + definitions.join(', ') + ');');
    const names = fields.map(({ key }) => identifier(key)).join(', ');
    for (let offset = 0; offset < rows.length; offset += 100) {
      const values = rows.slice(offset, offset + 100).map(row =>
        '(' + fields.map(({ key, type }) => columnValue(row[key], type)).join(', ') + ')',
      );
      statements.push('INSERT INTO ' + target + ' (' + names + ') VALUES\n' + values.join(',\n') + ';');
    }
  }

  return [...statements, '\nCOMMIT;\n'].join('\n');
}
