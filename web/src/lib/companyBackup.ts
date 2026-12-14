import type { SupabaseClient } from '@supabase/supabase-js';
import { strToU8, zipSync, type Zippable } from 'fflate';

import { companyBackupSql, type CompanyBackup } from './companyBackupSql';

type Folder = 'contratos' | 'faturas' | 'comprovativos' | 'fotografias' | 'documentos';

const fileFields: Partial<Record<string, Folder>> = {
  logo_url: 'fotografias', avatar_url: 'fotografias', photo_url: 'fotografias',
  photos: 'fotografias', before_photos: 'fotografias', completion_photos: 'fotografias',
  contract_url: 'contratos', invoice_url: 'faturas', receipt_url: 'comprovativos',
  file_url: 'documentos', attachments: 'documentos',
};
type Reference = { folder: Folder; name: string };
const folders: Folder[] = ['contratos', 'faturas', 'comprovativos', 'fotografias', 'documentos'];

function category(label: string): Folder {
  const clean = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_-]/g, ' ');
  if (/\b(contratos?|contracts?|empreitada)\b/.test(clean)) return 'contratos';
  if (/\b(faturas?|facturas?|invoices?)\b/.test(clean)) return 'faturas';
  if (/\b(comprovativos?|comprovantes?|recibos?|receipts?)\b/.test(clean)) return 'comprovativos';
  if (/\b(fotografias?|fotos?|photos?)\b/.test(clean)) return 'fotografias';
  return 'documentos';
}

function sourceName(reference: string) {
  try {
    const url = new URL(reference);
    if (url.protocol === 'https:') return decodeURIComponent(url.pathname.split('/').pop() ?? '');
  } catch {
    // Embedded assets and invalid references have no source filename.
  }
  return '';
}

function collectReferences(value: unknown, found: Map<string, Map<Folder, string>>, context?: Reference) {
  if (typeof value === 'string') {
    const reference = value.trim();
    if (context && reference) {
      const categories = found.get(reference) ?? new Map<Folder, string>();
      const name = context.name || sourceName(reference);
      const folder = context.folder === 'documentos' ? category(name) : context.folder;
      if (!categories.has(folder)) categories.set(folder, name);
      found.set(reference, categories);
    }
    for (const match of value.matchAll(/<!--CASTELLO_(?:[A-Z]+_)?META:([\s\S]*?)-->/g)) {
      try {
        collectReferences(JSON.parse(match[1]), found);
      } catch {
        // Invalid legacy metadata remains visible in the SQL export.
      }
    }
  } else if (Array.isArray(value)) {
    value.forEach(item => collectReferences(item, found, context));
  } else if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    const label = typeof row.doc_type === 'string' ? row.doc_type : '';
    const name = typeof row.name === 'string' && label ? row.name : '';
    Object.entries(row).forEach(([key, item]) => {
      const field = fileFields[key];
      const folder = key === 'file_url' && label ? category(label) : field;
      collectReferences(item, found, folder ? { folder, name } : context);
    });
  }
}

function archiveName(name: string, index: number, extension: string) {
  const base = name.replace(/\.[a-z\d]{2,5}$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100);
  return String(index).padStart(3, '0') + '-' + (base || 'ficheiro') + '.' + extension;
}

function csvCell(value: string) {
  const safe = /^[=+@\s-]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/avif': 'avif', 'image/gif': 'gif', 'application/pdf': 'pdf',
};
const privatePrefix = '/storage/v1/object/authenticated/castello-private/';

async function readFile(client: SupabaseClient, companyId: string, reference: string): Promise<Blob> {
  const embedded = /^data:([^;,]+);base64,([\s\S]+)$/.exec(reference);
  if (embedded && extensions[embedded[1]]) {
    return new Blob([Uint8Array.from(atob(embedded[2]), char => char.charCodeAt(0))], { type: embedded[1] });
  }

  const url = new URL(reference);
  const storageOrigin = new URL(client.storage.from('castello-private').getPublicUrl('placeholder').data.publicUrl).origin;
  if (url.origin === storageOrigin && url.pathname.startsWith(privatePrefix)) {
    const path = decodeURIComponent(url.pathname.slice(privatePrefix.length));
    if (path.split('/')[0] !== companyId) throw new Error('Invalid company file');
    const { data, error } = await client.storage.from('castello-private').download(path);
    if (error || !data) throw new Error('File unavailable');
    return data;
  }

  const isCloudinary = url.hostname === 'res.cloudinary.com';
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      (!isCloudinary && !url.hostname.endsWith('.googleusercontent.com'))) {
    throw new Error('External reference');
  }
  if (isCloudinary) {
    // Undo Castello's display transformation to preserve the original uploaded image.
    url.pathname = url.pathname.replace(/(\/image\/upload\/)f_auto,q_auto(?:,w_\d+,c_limit)?\//, '$1');
  }
  const response = await fetch(url.href, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('File unavailable');
  return response.blob();
}

export async function makeCompanyBackup(client: SupabaseClient, companyId: string) {
  const { data, error } = await client.rpc('export_company_backup', { p_company_id: companyId });
  if (error || !data || data.company_id !== companyId) throw new Error('Could not export company records');
  const backup: CompanyBackup = data;
  const references = new Map<string, Map<Folder, string>>();
  collectReferences(backup.tables, references);
  const archive: Zippable = { 'empresa.sql': strToU8(companyBackupSql(backup, companyId)) };
  for (const folder of folders) archive[folder] = {};
  const manifest = ['categoria,origem,caminho,estado'];
  let unavailable = 0;
  let index = 0;

  for (const [reference, categories] of references) {
    index += 1;
    let bytes: Uint8Array | undefined;
    let extension = 'bin';
    try {
      const file = await readFile(client, companyId, reference);
      extension = extensions[file.type.split(';')[0]] ?? 'bin';
      const content = new Uint8Array(await file.arrayBuffer());
      if (!content.length) throw new Error('Empty file');
      bytes = content;
    } catch {
      unavailable += 1;
    }
    for (const [folder, name] of categories) {
      const filename = archiveName(name, index, extension);
      if (bytes) (archive[folder] as Zippable)[filename] = bytes;
      const origin = reference.startsWith('data:') ? 'inline:' + index : reference;
      manifest.push([folder, origin, bytes ? folder + '/' + filename : '', bytes ? 'incluído' : 'indisponível']
        .map(csvCell).join(','));
    }
  }

  archive['ficheiros.csv'] = strToU8('\ufeff' + manifest.join('\r\n') + '\r\n');
  return {
    file: new Blob([zipSync(archive, { level: 0 })], { type: 'application/zip' }),
    createdAt: backup.created_at,
    unavailable,
  };
}
