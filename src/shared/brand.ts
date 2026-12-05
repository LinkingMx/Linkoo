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

// Hidden until Linking publishes its own pages.
export const communityUrl: string | null = null;
export const docsUrl: string | null = null;
export const legalLinks: { terms: string; privacy: string } | null = null;

export const showReportBug = true; // opens Linking support, never n8n
export const showCommunity = communityUrl !== null;
