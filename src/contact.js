// Les paramètres Supabase priment sur ces valeurs de secours au chargement du site.
export const DEFAULT_CONTACT = Object.freeze({
  agency_name: 'DOMORA',
  telephone: '+216 50 767 571',
  whatsapp: '+216 50 767 571',
  email: 'domora117@gmail.com',
  address: 'Tunis, Tunisie',
});

export const cleanPhone = value => (value || '').replace(/[^\d+]/g, '');
export const whatsappLink = (number, message = '') => {
  const digits = (number || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}${message ? '?text=' + encodeURIComponent(message) : ''}` : '';
};
export const mapsLink = address => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || 'Tunis, Tunisie')}`;
