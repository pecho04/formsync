import type { MissingDocument } from './completeness';

interface EmailDraftOptions {
  clientName: string;
  contactName?: string;
  contactSalutation?: string;
  taxType: string;
  period: string;
  missing: MissingDocument[];
  advisorName?: string;
}

function buildSalutation(salutation?: string, contactName?: string): string {
  const name = contactName?.trim();
  switch (salutation) {
    case 'pan':    return name ? `Vážený pane ${name},` : 'Vážený pane,';
    case 'pani':   return name ? `Vážená paní ${name},` : 'Vážená paní,';
    case 'slecna': return name ? `Vážená slečno ${name},` : 'Vážená slečno,';
    default:       return name ? `Dobrý den, ${name},` : 'Dobrý den,';
  }
}

const TAX_TYPE_LABELS: Record<string, string> = {
  DPH: 'přiznání k DPH',
  DPFO: 'přiznání k dani z příjmů fyzických osob',
  DPPO: 'přiznání k dani z příjmů právnických osob',
  SILNICNI: 'přiznání k silniční dani',
  OTHER: 'daňové přiznání',
};

export function generateEmailDraft(opts: EmailDraftOptions, bodyTemplate?: string): string {
  if (bodyTemplate) {
    return applyTemplate(bodyTemplate, opts);
  }
  return generateDefault(opts);
}

function applyTemplate(template: string, opts: EmailDraftOptions): string {
  const { clientName, contactName, contactSalutation, taxType, period, missing, advisorName = 'daňová poradkyně' } = opts;
  const salutation = buildSalutation(contactSalutation, contactName);
  const taxLabel = TAX_TYPE_LABELS[taxType] ?? taxType;

  const requiredMissing = missing.filter((m) => m.required && m.status === 'missing');
  const requiredPartial = missing.filter((m) => m.required && m.status === 'partial');
  const optionalItems = missing.filter((m) => !m.required && m.status !== 'received');

  let missingDocs = '';
  if (requiredMissing.length > 0) {
    missingDocs += 'Chybějící povinné podklady:\n';
    missingDocs += requiredMissing.map((m) => `  – ${m.label}`).join('\n');
    missingDocs += '\n';
  }
  if (requiredPartial.length > 0) {
    if (missingDocs) missingDocs += '\n';
    missingDocs += 'Neúplné podklady:\n';
    missingDocs += requiredPartial.map((m) =>
      m.partial_note ? `  – ${m.label}: ${m.partial_note}` : `  – ${m.label}`
    ).join('\n');
    missingDocs += '\n';
  }
  if (optionalItems.length > 0) {
    if (missingDocs) missingDocs += '\n';
    missingDocs += 'Doporučené (nepovinné):\n';
    missingDocs += optionalItems.map((m) => `  – ${m.label}`).join('\n');
    missingDocs += '\n';
  }

  return template
    .replace(/\{\{salutation\}\}/g, salutation)
    .replace(/\{\{client_name\}\}/g, clientName)
    .replace(/\{\{contact_name\}\}/g, contactName ?? '')
    .replace(/\{\{tax_type\}\}/g, taxType)
    .replace(/\{\{tax_label\}\}/g, taxLabel)
    .replace(/\{\{period\}\}/g, period)
    .replace(/\{\{missing_docs\}\}/g, missingDocs.trim())
    .replace(/\{\{advisor_name\}\}/g, advisorName);
}

function generateDefault(opts: EmailDraftOptions): string {
  const { clientName, contactName, contactSalutation, taxType, period, missing, advisorName = 'daňová poradkyně' } = opts;
  const taxLabel = TAX_TYPE_LABELS[taxType] ?? TAX_TYPE_LABELS.OTHER;

  const requiredMissing = missing.filter((m) => m.required && m.status === 'missing');
  const requiredPartial = missing.filter((m) => m.required && m.status === 'partial');
  const optionalMissing = missing.filter((m) => !m.required && m.status === 'missing');
  const optionalPartial = missing.filter((m) => !m.required && m.status === 'partial');

  const salutation = buildSalutation(contactSalutation, contactName);
  let body = `${salutation}\n\n`;
  body += `obracím se na Vás v souvislosti se zpracováním ${taxLabel} za období ${period}.\n\n`;

  if (requiredMissing.length > 0) {
    body += `Pro dokončení zpracování jsou nutné následující podklady, které jsem dosud neobdržela:\n\n`;
    body += requiredMissing.map((m) => `  – ${m.label}`).join('\n');
    body += '\n\n';
  }

  if (requiredPartial.length > 0) {
    body += `Následující povinné podklady byly dodány neúplně a je třeba je doplnit:\n\n`;
    body += requiredPartial.map((m) =>
      m.partial_note ? `  – ${m.label}: ${m.partial_note}` : `  – ${m.label}`
    ).join('\n');
    body += '\n\n';
  }

  if (optionalMissing.length > 0 || optionalPartial.length > 0) {
    body += `Dále by bylo vhodné doložit nebo doplnit (nepovinné, ale doporučené):\n\n`;
    body += [...optionalMissing, ...optionalPartial].map((m) =>
      m.partial_note ? `  – ${m.label}: ${m.partial_note}` : `  – ${m.label}`
    ).join('\n');
    body += '\n\n';
  }

  body += `Prosím o zaslání výše uvedených dokumentů co nejdříve, aby bylo možné dodržet zákonný termín podání.\n\n`;
  body += `V případě dotazů jsem Vám plně k dispozici.\n\n`;
  body += `S pozdravem,\n${advisorName}`;

  return body;
}

export const DEFAULT_EMAIL_TEMPLATE = `{{salutation}}

obracím se na Vás v souvislosti se zpracováním {{tax_label}} za období {{period}}.

{{missing_docs}}

Prosím o zaslání výše uvedených dokumentů co nejdříve, aby bylo možné dodržet zákonný termín podání.

V případě dotazů jsem Vám plně k dispozici.

S pozdravem,
{{advisor_name}}`;
