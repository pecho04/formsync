const ARES_BASE = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest';

export interface AresSubject {
  ico: string;
  name: string;
  address: string;
  legalForm: string;
  vatPayer: boolean;
}

export async function lookupIco(ico: string): Promise<AresSubject> {
  const clean = ico.replace(/\s/g, '').padStart(8, '0');
  const res = await fetch(`${ARES_BASE}/ekonomicke-subjekty/${clean}`);

  if (res.status === 404) throw new Error(`ICO ${ico} nenalezeno v ARESu`);
  if (!res.ok) throw new Error(`ARES API chyba: ${res.status}`);

  const data = await res.json() as Record<string, any>;

  const adresa = (data.sidlo ?? {}) as Record<string, any>;
  const addressParts = [
    adresa.nazevUlice,
    adresa.cisloDomovni ? `${adresa.cisloDomovni}${adresa.cisloOrientacni ? `/${adresa.cisloOrientacni}` : ''}` : null,
    adresa.nazevObce,
    adresa.psc,
  ].filter(Boolean);

  return {
    ico: data.ico ?? clean,
    name: data.obchodniJmeno ?? '',
    address: addressParts.join(', '),
    legalForm: data.pravniForma?.nazev ?? '',
    vatPayer: !!(data.dic),
  };
}
