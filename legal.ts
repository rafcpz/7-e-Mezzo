// The «Privacy e licenze» page (components/PrivacyPage.tsx): its address and who answers for the data.

export const PRIVACY_HASH = '#/privacy';

export const isPrivacyHash = (hash: string): boolean => hash === PRIVACY_HASH;

/**
 * Who runs the app and how to write to them, shown to everyone. The law asks for both: while this is
 * `null` the page says that they are missing, and must not be published.
 */
export const OWNER: { name: string; email: string } | null = null;
