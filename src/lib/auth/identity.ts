/**
 * Sign-in identities.
 *  - Customers: phone number (+ password); email optional.
 *    Without an email we store a private placeholder address on the account.
 *  - Staff: username created by the administrator (+ password).
 * Placeholder addresses use the reserved ".local" domain and never receive mail.
 */
export const STAFF_EMAIL_DOMAIN = "staff.soliha.local";
export const PHONE_EMAIL_DOMAIN = "phone.soliha.local";

export const staffEmail = (username: string) => `${username.trim().toLowerCase()}@${STAFF_EMAIL_DOMAIN}`;
export const phoneEmail = (e164: string) => `${e164.replace(/\D/g, "")}@${PHONE_EMAIL_DOMAIN}`;
export const isPlaceholderEmail = (email: string | null | undefined) => !!email && email.endsWith(".local");
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,30}$/;
