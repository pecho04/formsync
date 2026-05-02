import { getDb } from '../db/database';

interface ExportCase {
  ico: string;
  clientName: string;
  address: string;
  legalForm: string;
  vatPayer: boolean;
  taxType: string;
  period: string;
  deadline: string | null;
  notes: string | null;
  deliveryRef: string | null;
  deliveryDate: string | null;
  p7sVerified: boolean;
  p7sFileName: string | null;
}

export function exportCasesToCsv(caseIds: number[]): string {
  const db = getDb();

  const rows: ExportCase[] = caseIds.map((id) => {
    const row = db.prepare(`
      SELECT
        cl.ico, cl.name, cl.address, cl.legal_form, cl.vat_payer,
        ca.tax_type, ca.period, ca.deadline, ca.notes,
        ca.delivery_ref, ca.delivery_date, ca.p7s_verified, ca.p7s_file_name
      FROM cases ca
      JOIN clients cl ON cl.id = ca.client_id
      WHERE ca.id = ?
    `).get(id) as any;

    if (!row) throw new Error(`Case ${id} not found`);

    return {
      ico: row.ico,
      clientName: row.name,
      address: row.address ?? '',
      legalForm: row.legal_form ?? '',
      vatPayer: !!row.vat_payer,
      taxType: row.tax_type,
      period: row.period,
      deadline: row.deadline,
      notes: row.notes,
      deliveryRef: row.delivery_ref,
      deliveryDate: row.delivery_date,
      p7sVerified: !!row.p7s_verified,
      p7sFileName: row.p7s_file_name,
    };
  });

  const header = [
    'ICO',
    'Nazev',
    'Adresa',
    'Pravni_forma',
    'Platce_DPH',
    'Typ_dane',
    'Obdobi',
    'Termin',
    'Poznamky',
    'Ref_doruceni',
    'Datum_doruceni',
    'P7S_overeno',
    'P7S_soubor',
  ].join(';');

  const lines = rows.map((r) =>
    [
      r.ico,
      csvEscape(r.clientName),
      csvEscape(r.address),
      csvEscape(r.legalForm),
      r.vatPayer ? 'ANO' : 'NE',
      r.taxType,
      r.period,
      r.deadline ?? '',
      csvEscape(r.notes ?? ''),
      csvEscape(r.deliveryRef ?? ''),
      r.deliveryDate ?? '',
      r.p7sVerified ? 'ANO' : 'NE',
      csvEscape(r.p7sFileName ?? ''),
    ].join(';')
  );

  return [header, ...lines].join('\r\n');
}

function csvEscape(value: string): string {
  if (value.includes(';') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
