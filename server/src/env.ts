export interface Env {
  ECONOMY: DurableObjectNamespace;
  FEEDS: DurableObjectNamespace;
  DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_PROJECT_NUMBER: string;
  /** "dev" enables debug routes. */
  ENV?: string;
}
