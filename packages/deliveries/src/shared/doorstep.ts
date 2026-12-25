/**
 * What a phone says with one press, kept as what it is: each reader then has
 * it in their own language. Only what somebody typed is kept as words.
 */

/** The places a driver need not type. */
export const LEFT_AT = { garage: 'Garage door', terrace: 'Terrace', shed: 'Shed' };
/** Why a hand-over or a try has no signature or no photo where the shop asks for one. */
export const NO_PROOF = { cannot_sign: 'They could not sign', no_camera: 'The camera did not work', dark: 'It was too dark', people: 'Somebody stood in the picture' };

export type LeftAt = keyof typeof LEFT_AT;
export type NoProof = keyof typeof NO_PROOF;

/** A code as it was read, where it is one this version knows. */
export const leftAtOf = (value: unknown): LeftAt | null => (typeof value === 'string' && value in LEFT_AT ? (value as LeftAt) : null);
export const noProofOf = (value: unknown): NoProof | null => (typeof value === 'string' && value in NO_PROOF ? (value as NoProof) : null);
