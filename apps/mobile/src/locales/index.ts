import { da } from "./da";

/** The shape every locale must fill. A second language is typed as this. */
export type Copy = typeof da;

/** The text of the app. Only Danish exists. See docs/adr/0072. */
export const copy: Copy = da;
