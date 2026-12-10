/**
 * Starter catalogue. PRICES for the newer pieces, finishes and measurements are PLACEHOLDERS until the studio confirms each piece:
 * edit them here and run `npm run seed`, or (better) use Admin -> Products once the site is running.
 *
 * group: 'jewelry' | 'leather'. The Leather Collection has exactly two categories: luggage-tags and keychains.
 * glyph: which preview shape the engraving studio draws (necklace, bar, cross, sidecross, bracelet, ring, bone, keychain, luggagetag).
 * finishes: e.g. ['Gold', 'Silver'] (or leather colours). images: one photo per finish -> { url, finish }.
 * specs: measurements that apply to the piece, e.g. { label: 'Chain length', value: '18 in' }. Left empty on purpose:
 *        the shop shows "To be confirmed" until the studio supplies the real numbers (necklaces: chain length + pendant size).
 */
const ph = (n) => `/assets/photos/${n}.jpg`;
export const products = [
  { slug: 'bar-necklace', name: 'Bar Necklace', group: 'jewelry', category: 'necklaces', glyph: 'bar', price: 44, sort: 1, description: 'Polished bar pendant on a fine chain, engraved to order.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('necklace-bar-gold'), finish: 'Gold' }, { url: ph('necklace-bar-silver'), finish: 'Silver' }] },
  { slug: 'disc-necklace', name: 'Disc Necklace', group: 'jewelry', category: 'necklaces', glyph: 'necklace', price: 46, sort: 2, description: 'Disc pendant, engraved front and back.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('necklace-disc-gold'), finish: 'Gold' }, { url: ph('necklace-disc-silver'), finish: 'Silver' }] },
  { slug: 'sideways-cross-necklace', name: 'Sideways Cross Necklace', group: 'jewelry', category: 'necklaces', glyph: 'sidecross', price: 46, sort: 3, description: 'A sideways cross on a delicate chain.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('necklace-cross-gold'), finish: 'Gold' }, { url: ph('necklace-cross-silver'), finish: 'Silver' }] },
  { slug: 'cross-pendant-necklace', name: 'Cross Pendant Necklace', group: 'jewelry', category: 'necklaces', glyph: 'cross', price: 48, sort: 4, description: 'A classic upright cross pendant, engraved to order.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('pendant-cross-gold'), finish: 'Gold' }, { url: ph('pendant-cross-silver'), finish: 'Silver' }] },
  { slug: 'bar-bracelet', name: 'Bar Slider Bracelet', group: 'jewelry', category: 'bracelets', glyph: 'bracelet', price: 38, sort: 5, description: 'Adjustable slider bracelet with an engraved bar.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('bracelet-slider-gold'), finish: 'Gold' }, { url: ph('bracelet-slider-silver'), finish: 'Silver' }] },
  { slug: 'curb-bar-bracelet', name: 'Slim Curb Bar Bracelet', group: 'jewelry', category: 'bracelets', glyph: 'bracelet', price: 40, sort: 6, description: 'Curb chain bracelet with an engraved bar.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('bracelet-curb-gold'), finish: 'Gold' }, { url: ph('bracelet-curb-silver'), finish: 'Silver' }] },
  { slug: 'extender-curb-bracelet', name: 'Curb Bracelet with Extender', group: 'jewelry', category: 'bracelets', glyph: 'bracelet', price: 42, sort: 7, description: 'Curb chain bar bracelet with an extender chain for an easy fit.', finishes: ['Gold'], specs: [], images: [{ url: ph('bracelet-extender-gold'), finish: 'Gold' }] },
  { slug: 'id-bracelet', name: 'Wide ID Bracelet', group: 'jewelry', category: 'bracelets', glyph: 'bracelet', price: 44, sort: 8, description: 'Wide curb link ID bracelet with a long engraving plate.', finishes: ['Silver'], specs: [], images: [{ url: ph('bracelet-id-silver'), finish: 'Silver' }] },
  { slug: 'twist-ring', name: 'Twist Ring', group: 'jewelry', category: 'rings', glyph: 'ring', price: 34, sort: 9, description: 'Adjustable twisted-band ring with an engraved disc.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('ring-twist-gold'), finish: 'Gold' }, { url: ph('ring-twist-silver'), finish: 'Silver' }] },
  { slug: 'dog-tag', name: 'Bone Dog Tag', group: 'jewelry', category: 'dog-tags', glyph: 'bone', price: 42, sort: 10, description: 'Bone-shaped pet tag with your words, engraved to order.', finishes: ['Gold', 'Silver'], specs: [], images: [{ url: ph('dogtag-bone-gold'), finish: 'Gold' }, { url: ph('dogtag-bone-silver'), finish: 'Silver' }] },
  { slug: 'leather-luggage-tag', name: 'Leather Luggage Tag', group: 'leather', category: 'luggage-tags', glyph: 'luggagetag', price: 32, sort: 11, description: 'Leather luggage tag, engraved to order.', finishes: ['Brown', 'White'], specs: [], images: [{ url: ph('luggage-tag-brown'), finish: 'Brown' }, { url: ph('luggage-tag-white'), finish: 'White' }] },
  { slug: 'keychain', name: 'Leather Keychain', group: 'leather', category: 'keychains', glyph: 'keychain', price: 28, sort: 12, description: 'Leather keychain engraved with a name, date or phrase.', finishes: ['White'], specs: [], images: [{ url: ph('keychain-white'), finish: 'White' }] },
];

/** Pieces from older versions of the catalogue that are no longer sold: the seed switches them off (never deletes). */
export const retired = ['heart-paperclip-bracelet', 'claw-clip', 'compact-mirror'];
