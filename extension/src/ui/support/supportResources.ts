/**
 * Where the support card's links lead. Both are always shown, side by side (design 4).
 *
 * ERAN: 1201, emotional first aid by phone and chat (Product Spec). Dialled with a `tel:` link.
 * SAHAR: online support, opened in a new tab (`target="_blank"` with `noopener noreferrer`).
 *
 * Opening hours are NOT shown anywhere: they are still unconfirmed (T15), so none is invented.
 */
export const ERAN_HREF = "tel:1201";
export const SAHAR_HREF = "https://sahar.org.il/help/";
/** MDA, for immediate danger. PROPOSED (21 December 2026): to confirm with T15. */
export const EMERGENCY_HREF = "tel:101";
