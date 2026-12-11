/**
 * Shapes shared by the API and the pages. Plain module: safe on both sides.
 */
import type { MatchField, MatchType } from './match';
import type { CapassoListKind } from './parse';

export const CAPASSO_LIST_NAMES: Record<CapassoListKind, string> = {
  ONI_TOP80K: 'ONI TOP 80K',
  BROADCAST_NO_INFO: 'No Info Broadcast',
};

export interface CapassoReleaseInfo {
  id: string;
  label: string;
  distributionLabel: string;
  /** YYYY-MM-DD */
  cutoffDate: string;
  publishedAt: string | null;
  oniCount: number;
  broadcastCount: number;
}

export interface CapassoMatchInfo {
  term: string;
  type: MatchType;
  label: string;
  score: number;
  field: MatchField;
  matched: string;
}

/** One list row an artist is allowed to see: it matched their search. */
export interface CapassoResultRow {
  id: string;
  list: CapassoListKind;
  listName: string;
  rank: number | null;
  oniCode: string | null;
  title: string;
  titleFromDate: boolean;
  subtitle: string | null;
  performer: string | null;
  writers: string | null;
  isrc: string | null;
  firstInformedDate: string | null;
  broadcastDate: string | null;
  tapeNumber: string | null;
  channel: string | null;
  period: string | null;
  publishers: string | null;
  strong: boolean;
  best: CapassoMatchInfo;
  matches: CapassoMatchInfo[];
}

export interface CapassoSearchResponse {
  release: CapassoReleaseInfo | null;
  results: CapassoResultRow[];
  perTerm: { term: string; count: number; truncated: boolean }[];
  /** terms not searched, with why */
  rejected: { term: string; reason: string }[];
}

export interface CapassoWatchlistInfo {
  terms: string[];
  lastCheckedReleaseId: string | null;
  lastCheckedAt: string | null;
  /** a release was published since this person last checked */
  newReleaseSinceLastCheck: boolean;
}

export const CAPASSO_NOTIFY_EMAIL = 'notifications@capasso.co.za';
export const CAPASSO_PORTAL_URL = 'https://www.capasso.co.za';

/** What a member does about a match, in order. */
export const CAPASSO_CLAIM_STEPS = [
  'Register the work on the CAPASSO member portal, if it is not registered yet, and note its CAPASSO Work ID.',
  `Email ${CAPASSO_NOTIFY_EMAIL} with the CAPASSO Work ID and the ONI code shown here. A No Info Broadcast line has no ONI code: quote the line as shown (title, channel, broadcast date, tape number).`,
  'Do it before the cut-off date. Under CAPASSO rule 6.9.1 unclaimed digital royalties are held for three years and paid at the original rate if claimed in time; after that they go to other members.',
] as const;

export const MAX_SEARCH_TERMS = 10;
export const MAX_TERM_LENGTH = 120;
export const MAX_SAVED_TERMS = 20;
