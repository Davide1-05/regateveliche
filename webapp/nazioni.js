// ==============================================================================
// NAZIONI: codici usati sulle vele (ISO 3166 alpha-3 / World Sailing)
// ==============================================================================

export const NAZIONI = {
  ARG: 'Argentina',
  AUS: 'Australia',
  AUT: 'Austria',
  BAH: 'Bahamas',
  BEL: 'Belgio',
  BER: 'Bermuda',
  BRA: 'Brasile',
  CAN: 'Canada',
  CAY: 'Isole Cayman',
  CHI: 'Cile',
  CHN: 'Cina',
  CRO: 'Croazia',
  CYP: 'Cipro',
  DEN: 'Danimarca',
  ESP: 'Spagna',
  EST: 'Estonia',
  FIN: 'Finlandia',
  FRA: 'Francia',
  GBR: 'Regno Unito',
  GER: 'Germania',
  GRE: 'Grecia',
  HKG: 'Hong Kong',
  HUN: 'Ungheria',
  IND: 'India',
  IRL: 'Irlanda',
  ISL: 'Islanda',
  ISR: 'Israele',
  ITA: 'Italia',
  JPN: 'Giappone',
  KGZ: 'Kirghizistan',
  KOR: 'Corea del Sud',
  LAT: 'Lettonia',
  LTU: 'Lituania',
  MEX: 'Messico',
  MON: 'Monaco',
  NED: 'Paesi Bassi',
  NOR: 'Norvegia',
  NZL: 'Nuova Zelanda',
  PHI: 'Filippine',
  POL: 'Polonia',
  POR: 'Portogallo',
  ROU: 'Romania',
  RSA: 'Sudafrica',
  RUS: 'Russia',
  SLO: 'Slovenia',
  SUI: 'Svizzera',
  SWE: 'Svezia',
  TUR: 'Turchia',
  URU: 'Uruguay',
  USA: 'Stati Uniti',
  VEN: 'Venezuela',
};

export const CODICI_NAZIONE = Object.keys(NAZIONI);

// Restituisce { code, name } se nel numero c'è un codice nazione, altrimenti null
export function ricavaNazione(numero) {
  const token = (numero || '').toUpperCase().split(/\s+/);
  const code = token.find(t => CODICI_NAZIONE.includes(t));
  return code ? { code, name: NAZIONI[code] } : null;
}