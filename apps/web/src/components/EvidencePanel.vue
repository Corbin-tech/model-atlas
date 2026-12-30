<script setup lang="ts">
import { computed } from "vue";
import { publicSource, subjectLink } from "../evidenceLinks";
import type { EvidenceOverview, ModelSummary } from "@model-atlas/shared";

const props = defineProps<{
  models: ModelSummary[];
  evidence: EvidenceOverview;
}>();

const total = computed(() =>
  props.evidence.sources.reduce((n, s) => n + s.observationCount, 0),
);
import {
  shortValue,
  shortTime,
  fieldName,
  shortHash,
  confidenceLabel,
} from "../evidenceFormat";
</script>

<template>
  <article class="ma-card ma-card--span12">
    <div class="ma-card-header">
      <h3 class="ma-card-title">Evidence pipeline</h3>
      <span class="ma-badge ma-badge--primary">Connector records · UTC</span>
    </div>
    <div class="ma-card-body">
      <p
        v-if="
          !evidence.sources.length &&
          !evidence.observations.length &&
          !evidence.changes.length
        "
        class="ma-copy"
      >
        No connector records returned. The standalone demo has no connected
        sources. Its illustrative measurements have no supporting observations.
      </p>
      <p v-else class="ma-copy">
        Connector records are separate from model scores. Confidence describes
        extraction. A successful job does not verify a score. Repeat fetches
        confirm unchanged content. A source is stale after 14 days without a
        successful fetch.
      </p>
      <div class="ma-evidence-grid">
        <section aria-labelledby="evidence-sources-title">
          <h4 id="evidence-sources-title" class="ma-evidence-title">
            Source registry
          </h4>
          <div
            v-if="evidence.sources.length"
            class="ma-table-wrap ma-scroll"
            tabindex="0"
          >
            <table class="ma-table" aria-labelledby="evidence-sources-title">
              <caption class="ma-caption">
                <span>Registered connector sources and document counts</span>
              </caption>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Permission</th>
                  <th scope="col" class="num">Docs</th>
                  <th scope="col" class="num">Observations</th>
                  <th scope="col" class="num">Last successful fetch</th>
                  <th scope="col">Last attempt</th>
                  <th scope="col">Job status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="source in evidence.sources" :key="source.key">
                  <td>
                    <div class="ma-evidence-source">
                      <a
                        v-if="publicSource(source)"
                        :href="publicSource(source)"
                        target="_blank"
                        rel="noreferrer"
                        >{{ source.name }}</a><span v-else>{{
                        source.name
                      }}</span>
                    </div>
                    <div class="ma-evidence-meta">
                      {{ source.sourceType }} · {{ source.trustTier }} ·
                      {{ source.parserVersion }} · {{ source.license }} ·
                      {{ shortHash(source.latestContentHash) }}
                    </div>
                  </td>
                  <td>{{ source.permissionBasis.replaceAll("_", " ") }}</td>
                  <td class="num">{{ source.documentCount }}</td>
                  <td class="num">{{ source.observationCount }}</td>
                  <td class="num">
                    {{ shortTime(source.lastFetchedAt) }}
                    <span
                      v-if="source.isStale"
                      class="ma-badge ma-badge--warning"
                      >Stale</span
                    >
                  </td>
                  <td>{{ shortTime(source.lastAttemptAt) }}</td>
                  <td>
                    <span
                      class="ma-badge"
                      :class="
                        source.lastJobStatus === 'succeeded'
                          ? 'ma-badge--good'
                          : 'ma-badge--warning'
                      "
                    >
                      {{ source.lastJobStatus ?? "unknown" }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="ma-empty">No sources returned.</div>
        </section>

        <section aria-labelledby="evidence-changes-title">
          <h4 id="evidence-changes-title" class="ma-evidence-title">
            Recent evidence changes · {{ evidence.changes.length }} shown
          </h4>
          <div
            v-if="evidence.changes.length"
            class="ma-table-wrap ma-scroll"
            tabindex="0"
          >
            <table class="ma-table" aria-labelledby="evidence-changes-title">
              <caption class="ma-caption">
                <span>Up to 12 changes, newest first</span>
              </caption>
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Field</th>
                  <th scope="col" class="num">Previous</th>
                  <th scope="col" class="num">Next</th>
                  <th scope="col" class="num">Seen</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="change in evidence.changes" :key="change.id">
                  <td>
                    <div class="ma-evidence-source">
                      <a
                        v-if="
                          subjectLink(
                            models,
                            change.subjectType,
                            change.subjectKey,
                            change.field,
                          )
                        "
                        :href="
                          subjectLink(
                            models,
                            change.subjectType,
                            change.subjectKey,
                            change.field,
                          )
                        "
                        >{{ change.subjectKey }}</a><span v-else>{{
                        change.subjectKey
                      }}</span>
                    </div>
                    <div class="ma-evidence-meta">{{ change.sourceName }}</div>
                  </td>
                  <td>{{ fieldName(change.field) }}</td>
                  <td class="num">{{ shortValue(change.previousValue) }}</td>
                  <td class="num">{{ shortValue(change.nextValue) }}</td>
                  <td class="num">{{ shortTime(change.firstSeenAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="ma-empty">
            No evidence changes yet. A baseline snapshot is not presented as a
            diff; later source changes will appear here.
          </div>
        </section>

        <section
          aria-labelledby="evidence-inspector-title"
          class="ma-evidence-wide"
        >
          <h4 id="evidence-inspector-title" class="ma-evidence-title">
            Evidence inspector
            <span v-if="evidence.observations.length"
              >· Latest {{ evidence.observations.length
              }}<template v-if="total >= evidence.observations.length">
                of {{ total }}</template
              >
              observations</span
            >
          </h4>
          <div
            v-if="evidence.observations.length"
            class="ma-table-wrap ma-scroll"
            tabindex="0"
          >
            <table class="ma-table" aria-labelledby="evidence-inspector-title">
              <caption class="ma-caption">
                <span>Latest observations across registered sources</span>
              </caption>
              <thead>
                <tr>
                  <th scope="col">Observation</th>
                  <th scope="col">Value</th>
                  <th scope="col" class="num">Confidence</th>
                  <th scope="col">Provenance</th>
                  <th scope="col" class="num">Observed</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in evidence.observations" :key="row.id">
                  <td>
                    <div class="ma-evidence-source">
                      <a
                        v-if="
                          subjectLink(
                            models,
                            row.subjectType,
                            row.subjectKey,
                            row.metric,
                          )
                        "
                        :href="
                          subjectLink(
                            models,
                            row.subjectType,
                            row.subjectKey,
                            row.metric,
                          )
                        "
                        >{{ row.subjectKey }}</a><span v-else>{{
                        row.subjectKey
                      }}</span>
                    </div>
                    <div class="ma-evidence-meta">
                      {{ fieldName(row.metric) }} ·
                      {{ row.status.replaceAll("_", " ") }} ·
                      {{ row.reviewState }} ·
                      {{
                        row.withdrawnAt
                          ? "withdrawn"
                          : row.isCurrent
                            ? "current record"
                            : "historical"
                      }}
                      {{ row.isStale ? "· stale" : "" }}
                    </div>
                  </td>
                  <td>{{ shortValue(row.value) }} {{ row.unit }}</td>
                  <td class="num">{{ confidenceLabel(row.confidence) }}</td>
                  <td>
                    <div class="ma-evidence-source">{{ row.sourceName }}</div>
                    <div class="ma-evidence-meta">
                      {{ row.parserVersion }} · {{ row.sourceLicense }} ·
                      {{ shortHash(row.contentHash) }} · document stored
                      {{ shortTime(row.fetchedAt) }} · last confirmed
                      {{ shortTime(row.lastConfirmedAt) }}
                    </div>
                  </td>
                  <td class="num">{{ shortTime(row.observedAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="ma-empty">
            No observations yet. Connector output will appear here with source
            hash, license, parser version, confidence, and extraction state.
          </div>
        </section>
      </div>
    </div>
  </article>
</template>
