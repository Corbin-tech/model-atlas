import { publicCitation } from "../domain/citations";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z } from "zod";
import {
  evidenceReviewInputSchema,
  filterModels,
  modelFilterSchema,
  observationFilterSchema,
} from "@model-atlas/shared";
import {
  bestProviderOffers,
  creatorProgress,
  type CatalogReader,
} from "../domain/catalog";
import { marketplaceListings } from "../domain/catalogEvidence";
import { connectorJobSchema } from "../connectors/types";
import type { EvidenceReader } from "../domain/evidence";
import { ingestJobSchema, type JobQueue } from "../queue/boss";

export interface TrpcContext {
  readOnly?: boolean;
  ready?: () => Promise<void>;
  catalog: CatalogReader;
  evidence: EvidenceReader;
  jobs: JobQueue;
  ingestionAuthorized: boolean;
  reviewAuthorized: boolean;
}

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  // tRPC sends stack traces to clients unless NODE_ENV is "production".
  isDev: process.env["NODE_ENV"] === "development",
  // An unexpected error can contain SQL and data, so only the log gets it.
  errorFormatter({ shape, error }) {
    if (error.code !== "INTERNAL_SERVER_ERROR") return shape;
    const { code, httpStatus, path } = shape.data;
    return {
      ...shape,
      message: "internal server error",
      data: { code, httpStatus, path },
    };
  },
});
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure.use(({ ctx, type, next }) => {
  if (type === "mutation" && ctx.readOnly)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Portfolio mode is read-only",
    });
  return next();
});

export const appRouter = t.router({
  health: publicProcedure.query(async ({ ctx }) => {
    try {
      await ctx.ready?.();
    } catch {
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Catalog unavailable, empty or migrations pending",
      });
    }
    return { ok: true as const };
  }),

  snapshot: publicProcedure.query(async ({ ctx }) => {
    const snapshot = await ctx.catalog.snapshot();
    return {
      ...snapshot,
      isDemo: ctx.catalog.isDemo === true,
      bestOffers: bestProviderOffers(snapshot.providers),
      creatorProgress: creatorProgress(snapshot.releases),
    };
  }),

  models: publicProcedure
    .input(modelFilterSchema.optional())
    .query(async ({ ctx, input }) => {
      const snapshot = await ctx.catalog.snapshot();
      const filter = input ?? modelFilterSchema.parse({});
      return {
        benchmark: snapshot.benchmark,
        generatedAt: snapshot.generatedAt,
        models: filterModels(snapshot.models, filter),
      };
    }),

  modelDetail: publicProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const snapshot = await ctx.catalog.snapshot();
      const model = snapshot.models.find((item) => item.slug === input.slug);
      if (!model)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Unknown model slug: ${input.slug}`,
        });
      return {
        model,
        benchmark: snapshot.benchmark,
        offers: snapshot.providers.filter(
          (offer) => offer.modelSlug === model.slug,
        ),
      };
    }),

  evidence: publicProcedure.query(async ({ ctx }) => ctx.evidence.overview()),

  observations: publicProcedure
    .input(observationFilterSchema)
    .query(async ({ ctx, input }) => ctx.evidence.observations(input)),

  modelEvidence: publicProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const snapshot = await ctx.catalog.snapshot();
      const model = snapshot.models.find((item) => item.slug === input.slug);
      if (!model)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Unknown model slug: ${input.slug}`,
        });
      const fields =
        snapshot.evidence.find((item) => item.modelSlug === model.slug)
          ?.fields ?? [];
      const rows = await ctx.evidence.forModel(
        model,
        fields.flatMap((f) =>
          f.applied && f.observationId ? [f.observationId] : [],
        ),
      );
      return {
        modelSlug: model.slug,
        huggingFaceId: model.huggingFaceId,
        fields,
        observations: rows.observations,
        marketplaceListings: marketplaceListings(rows.observations),
        benchmarks: rows.benchmarks,
      };
    }),

  reviewEvidence: publicProcedure
    .input(evidenceReviewInputSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.reviewAuthorized) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "evidence review requires the review token",
        });
      }
      if (input.evidenceUrl !== undefined && !publicCitation(input.evidenceUrl))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use a pre-approved public citation.",
        });
      const reviewId = await ctx.evidence.review(input);
      if (!reviewId)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Unknown ${input.targetType}: ${input.targetId}`,
        });
      return { reviewId };
    }),

  providers: publicProcedure
    .input(z.object({ modelSlug: z.string().min(1).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const snapshot = await ctx.catalog.snapshot();
      const offers = input?.modelSlug
        ? snapshot.providers.filter(
            (offer) => offer.modelSlug === input.modelSlug,
          )
        : snapshot.providers;
      return { offers, generatedAt: snapshot.generatedAt };
    }),

  enqueueIngestion: publicProcedure
    .input(ingestJobSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.ingestionAuthorized) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "ingestion requires a bearer token",
        });
      }
      const jobId = await ctx.jobs.enqueueIngest(input);
      return { jobId, accepted: true as const };
    }),

  enqueueConnectorRun: publicProcedure
    .input(connectorJobSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.ingestionAuthorized) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "connector ingestion requires a bearer token",
        });
      }
      const jobId = await ctx.jobs.enqueueConnectorRun(input);
      return { jobId, accepted: true as const };
    }),
});

export type AppRouter = typeof appRouter;
