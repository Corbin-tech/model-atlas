# Evidence API

This page describes how ingested evidence reaches the catalog, and which API fields a client can use. URL fields can now be null. Never assume a stored URL is a public citation.

## How evidence changes the catalog

A connector stores what a source states as an observation. An observation does not change the catalog until all of these are true:

1. It comes from the Hugging Face connector and methodology and matches a stored repository ID exactly. Missing IDs and display placeholders cannot match.
2. A reviewer approved it, and supplied an approved public HTTPS citation. The latest decision applies.
3. Its extraction confidence is 0.6 or more. An approval does not raise the confidence.

Guesses from a repository name have a confidence of 0.42 (alignment) and 0.38 (parameter count). They stay visible as evidence, but they never change the catalog. In practice only `license` can change now.

An approval confirms that Atlas read the source correctly. It does not prove that the source is right, so the observation keeps its `machine_extracted` status.

Benchmark evidence can be reviewed, but it never changes a score. Atlas has no approved rule that turns a run into a composite score.

## Field states

`snapshot.evidence` has one entry for each model. Each entry has `license`, `alignment` and `parameterCountBillion`.

| `state`                | Meaning                                              | `applied` |
| ---------------------- | ---------------------------------------------------- | --------- |
| `no_evidence`          | No usable observation. The value has no evidence.    | `false`   |
| `pending_review`       | An observation exists, but nobody reviewed it.       | `false`   |
| `low_confidence`       | Approved, but the extraction is too weak.            | `false`   |
| `approved`             | Approved, and still what the source states.          | `true`    |
| `changed_since_review` | The approved value applies, but the source moved on. | `true`    |

Show a value as reviewed only if `applied` is `true`. `observedValue` is what the source stated. It can differ from the catalog value when `applied` is `false`. `isStale` is `true` if no fetch confirmed the observation for 14 days.

The portfolio snapshot stores model-card observations for license, parameter count and context length. When a card does not state a parameter count, a separate `weights-metadata` source may record a derived count with the method (`index-total-size`, `safetensors-header` or `config-architecture`) and the exact file URL. Those observations stay `pending_review` until a reviewer approves them. Scores, prices and hardware stay empty when no permitted source states them.

## Procedures

| Procedure        | Type     | Input                                                                                            |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------ |
| `snapshot`       | query    | None. Adds `evidence`.                                                                           |
| `evidence`       | query    | None. Adds source and observation fields.                                                        |
| `observations`   | query    | `subjectKey`, `metric`, `sourceKey`, `reviewState`, `currentOnly`, `limit` (up to 100), `offset` |
| `modelEvidence`  | query    | `slug`                                                                                           |
| `reviewEvidence` | mutation | `targetType`, `targetId`, `decision`, `reviewer`, `evidenceUrl` (required to approve), `note`    |

`observations` returns `items` and `total`. By default it returns current rows only.

`modelEvidence` returns `fields`, `observations`, `marketplaceListings` and `benchmarks` for one model.

`reviewEvidence` needs `Authorization: Bearer $REVIEW_TOKEN`. The ingestion token does not work, so that automation cannot approve its own imports. Public responses do not include the reviewer name or the note.

## Source freshness

| Field                     | Meaning                                                             |
| ------------------------- | ------------------------------------------------------------------- |
| `lastFetchedAt`           | Latest successful fetch, also when the content did not change       |
| `lastAttemptAt`           | Latest finished run, also when it failed. Compare `lastJobStatus`.  |
| `lastObservationChangeAt` | Latest fetch that added or changed an observation                   |
| `isStale`                 | No successful fetch for 14 days, or no fetch at all                 |
| `latestContentHash`       | Hash of the latest fetch, also when the source returned to old data |

For an observation, `observedAt` is the first fetch that stated the value and `lastConfirmedAt` is the latest one. `withdrawnAt` is set when the source still lists the model but no longer states the value.

## Marketplace listings

A marketplace listing is one OpenRouter price for a model. No individual provider is identified. `scope` and `unavailable` say this in the data. Do not put listings in the provider table, and do not fill latency, throughput or region with a default.

Each price has its own `reviewState`. OpenRouter declares the link to the Hugging Face repository, and Atlas does not verify it.

## Notes for client code

- `CatalogSnapshot`, `EvidenceSourceStatus` and `EvidenceObservation` have new required fields. Test fixtures that build these types need them.
- An unexpected failure now returns the message `internal server error` with code `INTERNAL_SERVER_ERROR`, also in development. Do not parse the message. The API log has the reason.
- In demo mode each field is `no_evidence`, and `modelEvidence` returns empty lists.
- The evidence schemas moved to `packages/shared/src/evidence.ts`. The import path is still `@model-atlas/shared`.

## Integration details

- Review URLs must exactly match an entry in `PUBLIC_EVIDENCE_URLS`. Use canonical HTTPS URLs without user information, explicit ports, escaped components, queries, fragments or commas. Privately check the entire path. The API withholds custom URLs by default on both new and old records. Removing an entry hides its URL without deleting the review. Review judgments remain separate from permission to publish a link. Benchmark retrieval still requires an allowed host and does not grant publication rights.
- `modelEvidence.observations` includes current observations and the historical observations supporting applied fields. Check `isCurrent`, `withdrawnAt`, `reviewState` and `isStale` separately. Rejection of a newer observation does not restore the older source state. A new reading needs its own approval. Benchmark summaries are limited to 50 and never replace demo scores.
- A rejected marketplace identity cannot link prices. Explicitly closed listings withdraw prior claims. Absence from a partial response does not prove closure. Listings and provider offers stay separate.
- Each connector obtains a database-issued per-source run number before fetching. The transaction advances the applied number only for a newer successful run. Late results are recorded in job statistics with `superseded` set to true and do not update documents, confirmations, changes or withdrawals. Polling does not reconstruct pre-migration history.
