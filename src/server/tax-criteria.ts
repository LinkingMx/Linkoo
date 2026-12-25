const topic =
  /\b(?:iva|isr|ieps|imss|infonavit|resico|cfdi|ptu|cff|lisr|liva|rmf|vat|tax(?:es|able|ation)?|impuestos?|fiscal(?:es)?|tributari[oa]s?|contribuyentes?|miscelanea fiscal|seguro social|social security)\b/;
const authority = /\bSAT\b|\b(?:el|del|al) sat\b/;
const criterion = [
  /%|\b(?:por ciento|percent)\b/,
  /\b(?:tasas?|tarifas?) (?:del?|general|cero|reducida|efectiva|\d)|\btax rates?\b/,
  /\b(?:iva|isr|ieps|vat)(?: (?:del?|al|es|is|at|of))* \d{1,2}\b(?![.,]?\d| (?:de|of) )/,
  /\b(?:articulos?|arts?\.?|articles?|reglas?|rules?|fraccion) \d/,
  /\b(?:plazos?|a mas tardar|fecha limite|dias habiles|deadlines?|prescriben?|vencen?|due)\b/,
  /\b(?:acreditables?|exent[oa]s?|exempt|gravad[oa]s?|grava|taxable|no objeto)\b/,
  /\b(?:causan?|generan?|llevan?|trasladan?) (?:el )?(?:iva|isr|ieps)\b/,
  /\b(?:se (?:les? )?retienen?|retener|withhold)\b/,
  /\b(?:obligatori[oa]s?|topes?|umas?|salarios? minimos?)\b/,
];
const deduction =
  /\b(?:no )?(?:deducibles?|deducir|se deducen?|deducibilidad|deductib(?:le|les|ility))\b/;
const insurance = /\b(?:seguros?(?! social)|poliza|aseguradora|gastos medicos|insurance|policy)\b/;
const businessTerm =
  /\d+(?:[.,]\d+)? ?(?:%|por ciento|percent) (?:de )?(?:descuento|anticipo|comision|propina|interes|enganche|discount|deposit|commission|tip|interest)\b/g;
const datedPossession =
  /\b(?:e\.?firma|fiel|creditos?|certificados?|sellos?|csd|contrasena|certificates?|password)\b/;
const expiry = /\b(?:vencen?|due)\b/g;

function statesCriterion(segment: string) {
  const plain = segment
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(businessTerm, '')
    .replace(/\bdomicilio fiscal\b/g, '');
  if (deduction.test(plain) && !insurance.test(plain)) return true;
  if (!topic.test(plain) && !authority.test(segment)) return false;
  const terms = datedPossession.test(plain) ? plain.replace(expiry, '') : plain;
  return criterion.some((pattern) => pattern.test(terms));
}

export function taxCriterion(...texts: Array<string | undefined>) {
  return texts.some((text) => text?.split(/[\n;!?]|\.\s+(?=\p{Lu})/u).some(statesCriterion));
}

export const taxCriteriaInstruction =
  'Never save tax or social security criteria, whoever states them: rates, deductibility, filing deadlines, law articles or rules, or how IVA, ISR, IEPS, IMSS or CFDI apply. They change, and the answer belongs in the ERP or with the tax adviser. Still save ordinary facts and preferences that only mention them, such as who the accountant is or that invoices go as PDF.';
export const taxCriteriaAnswer =
  'If the owner asked you to remember it, tell them plainly, in their language: you did not save it, because tax criteria change and a saved copy goes out of date, and they live in the reviewed tax source (the ERP or their tax adviser), not in your memory. Do not say that you will keep it in mind or only that no changes were recorded.';
export const taxCriteriaRejection =
  'states a tax criterion (rate, deductibility, deadline, law article or tax treatment), which memory never keeps because it changes; look it up in the ERP or ask the tax adviser each time';
