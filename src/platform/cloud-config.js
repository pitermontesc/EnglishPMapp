// The Supabase project that keeps learners' accounts. Both values are public by design: the
// project's row-level security lets each account read and write only its own rows
// (supabase/schema.sql). Empty until the project exists; the Account card then says so.
// The end-to-end drills point the app at a fake project through window.__cloud.
export const CLOUD = (typeof window !== "undefined" && window.__cloud) || {
  url: "",
  key: "",
};
