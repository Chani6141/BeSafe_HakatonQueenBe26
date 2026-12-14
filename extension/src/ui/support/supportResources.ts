/**
 * Where the support card's buttons lead.
 *
 * CONFIRMED (Product Spec): ERAN, 1201, emotional first aid by phone and chat. The card
 * dials it with a `tel:` link.
 *
 * UNCONFIRMED (T15, "confirm ERAN 1201 and SAHAR contact details and hours" is still open): the
 * SAHAR link. Nothing is invented here: while `sahar.href` is null the card simply does not
 * show SAHAR, instead of showing a service name that leads nowhere. When the storytelling lead
 * confirms the link, set it once at startup with `configureSupportResources`.
 *
 * STAGE 10 CHECK: the Playground's "SAHAR preview (fake link)" toggle and its placeholder URL
 * (`sahar.invalid`) live only in `playground/`. They must not end up in the production
 * extension bundle: grep the built output for "sahar.invalid" and for `configureSupportResources`
 * calls that set a SAHAR href before release.
 */
export interface SupportResources {
  eran: { href: string };
  sahar: { href: string | null };
}

const DEFAULT_RESOURCES: SupportResources = {
  eran: { href: "tel:1201" },
  sahar: { href: null },
};

let current: SupportResources = DEFAULT_RESOURCES;

export function getSupportResources(): SupportResources {
  return current;
}

/** Overrides parts of the resources. Call with no argument to go back to the defaults. */
export function configureSupportResources(update?: { sahar?: { href: string | null } }): void {
  current = { ...DEFAULT_RESOURCES, ...update };
}
