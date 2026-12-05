# The paid Apify fetch is removed

The opt-in Apify fetch is removed: the Store-actor `FetchAdapter`, its actor recordings, the `apify-client` library, and the settings `SEED_FETCH`, `SEED_APIFY_RECORDINGS`, `SEED_APIFY_ACTOR_ID` and `APIFY_TOKEN`. Apify is not used and is outdated. Live Transfermarkt facts come from Kader fetch, which is unchanged. A run that still carries the old settings ignores them and uses the default fetch.

This supersedes the choice of Apify as the source of Transfermarkt facts in ADR-0002, and the part of ADR-0015 that keeps the Store actor in the tree as Opt-in Apify. ADR-0002's rules still hold: facts only, our UUID as primary key, the vendor id on `ExternalId`, and not Nest.

The package keeps the name `@kit/seed-apify` and the path `seed/apify`: it is the Transfermarkt ingest. `SEED_APIFY_FIXTURE` and `SEED_APIFY_TEST_DATABASE_URL` belong to that package's fixture fetch and tests, not to the service.

Status: accepted. Supersedes ADR-0002 and ADR-0015 in part.
