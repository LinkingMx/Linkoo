// Linkoo brand contract. Single source for brand names and the links that used to point at n8n.
// Linkoo is built on Nod by n8n; keep the credit visible.

export const brandName = 'Linkoo';
export const brandCredit = 'by Nod';
export const brandCompany = 'Linking';

// Support replaces "Report bug" delivery to n8n.
export const supportEmail = 'hola@linking.com.mx';
export const supportWhatsappUrl = `https://wa.me/528144276993?text=${encodeURIComponent(
  'Hola Linking, necesito ayuda con Linkoo.',
)}`;
export const supportUrl = supportWhatsappUrl;
export const supportWhatsappLink = (text: string) =>
  `https://wa.me/528144276993?text=${encodeURIComponent(text)}`;
export const bugReportWhatsappLink = (summary: string) => {
  const text = `Linkoo bug report:\n${summary}`;
  return supportWhatsappLink(text.length > 1400 ? `${text.slice(0, 1399)}…` : text);
};

// Hidden until Linking publishes its own pages.
export const communityLinks = null as { discord: string; forum: string } | null;
export const docsUrl = null as string | null;
export const privacyUrl = 'https://linking.com.mx/linkoo/privacidad';
export const termsUrl = 'https://linking.com.mx/linkoo/terminos';
export const legalLinks = { terms: termsUrl, privacy: privacyUrl } as {
  terms: string;
  privacy: string;
} | null;

// Report bug opens Linking support, never n8n.
export const showReportBug = true;
