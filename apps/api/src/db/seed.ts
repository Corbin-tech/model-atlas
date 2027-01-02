import { config } from "../config";
import { openCatalog } from "../domain/openCatalog";
import { createDatabase } from "./client";
import { modelReleases, models, providerOffers } from "./schema";

async function seed(): Promise<void> {
  if (config.NODE_ENV === "production")
    throw new Error(
      "db:seed writes the sourced catalog snapshot; set NODE_ENV=development for a local database",
    );
  if (!config.DATABASE_URL)
    throw new Error("DATABASE_URL is required to seed Postgres");
  const { db, pool } = createDatabase(config.DATABASE_URL);
  const snapshot = openCatalog();
  await db
    .insert(models)
    .values(
      snapshot.models.map((model) => ({
        ...model,
        measuredAt: new Date(model.measuredAt),
        staleAfter: new Date(model.staleAfter),
      })),
    )
    .onConflictDoNothing({ target: models.slug });
  // Offers have no unique key, so a second run must not add them again.
  const existing = await db.select().from(providerOffers);
  const offers = snapshot.providers.filter(
    (offer) =>
      !existing.some(
        (row) =>
          row.provider === offer.provider && row.modelSlug === offer.modelSlug,
      ),
  );
  if (offers.length > 0)
    await db.insert(providerOffers).values(
      offers.map((offer) => ({
        ...offer,
        measuredAt: new Date(offer.measuredAt),
      })),
    );
  await db
    .insert(modelReleases)
    .values(snapshot.releases)
    .onConflictDoNothing({ target: modelReleases.releaseSlug });
  await pool.end();
  console.log(
    `seeded ${snapshot.models.length} models, ${offers.length} new provider offers`,
  );
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
