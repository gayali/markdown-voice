<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, CheckCircle2, Cpu, Loader2, Trash2, Volume2 } from 'lucide-vue-next'
import { PIPER_VOICE_CATALOG } from '@/services/tts/modelCatalog'
import { usePlayerStore } from '@/stores/player'

const playerStore = usePlayerStore()

const nativeLanguageOptions = computed(() => {
  const langs = new Set<string>(['en-US', 'en-GB'])
  for (const v of playerStore.nativeVoices) {
    if (v.lang) langs.add(v.lang)
  }
  return Array.from(langs).sort()
})

const filteredNativeVoices = computed(() => {
  if (!playerStore.nativeLang) return playerStore.nativeVoices
  const prefix = playerStore.nativeLang.split('-')[0]?.toLowerCase() ?? ''
  const matching = playerStore.nativeVoices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix),
  )
  return matching.length > 0 ? matching : playerStore.nativeVoices
})

const isSelectedPiperCached = computed(() =>
  playerStore.cachedPiperVoices.includes(playerStore.piperVoice),
)
const isPiperBusy = computed(
  () =>
    playerStore.piperStatus === 'downloading' ||
    playerStore.piperStatus === 'initializing' ||
    playerStore.piperStatus === 'synthesizing',
)
const showPiperStatus = computed(
  () =>
    isPiperBusy.value ||
    playerStore.piperStatus === 'error' ||
    playerStore.piperStatus === 'ready',
)
</script>

<template>
  <div role="tabpanel" class="flex-1 min-h-0 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
    <!-- Native Speech -->
    <article
      class="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-gutter-md cursor-pointer transition-colors duration-state-change"
      :class="
        playerStore.engine === 'native'
          ? 'border-2 border-light-primary dark:border-dark-primary'
          : 'border border-light-outline-variant dark:border-dark-outline-variant'
      "
      @click="playerStore.setEngine('native')"
    >
      <div class="flex items-center gap-gutter-sm">
        <Volume2
          class="w-4 h-4 shrink-0"
          :class="
            playerStore.engine === 'native'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          "
        />
        <h3 class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
          Browser Speech
        </h3>
      </div>

      <div
        v-if="!playerStore.nativeSupported"
        class="p-gutter-sm rounded border border-light-error/40 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-start gap-gutter-xs"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
        <span>Not supported in this browser.</span>
      </div>

      <div
        v-show="playerStore.engine === 'native' && playerStore.nativeSupported"
        class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
        @click.stop
      >
        <label class="flex flex-col gap-gutter-xs">
          <span
            class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Voice
          </span>
          <select
            v-model="playerStore.nativeVoice"
            class="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-body text-body-sm py-gutter-xs px-gutter-sm focus:ring-light-primary dark:focus:ring-dark-primary"
          >
            <option v-if="filteredNativeVoices.length === 0" value="">Default</option>
            <option v-for="voice in filteredNativeVoices" :key="voice.id" :value="voice.id">
              {{ voice.name }}
            </option>
          </select>
        </label>
        <label class="flex flex-col gap-gutter-xs">
          <span
            class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Language
          </span>
          <select
            v-model="playerStore.nativeLang"
            class="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-body text-body-sm py-gutter-xs px-gutter-sm focus:ring-light-primary dark:focus:ring-dark-primary"
          >
            <option v-for="lang in nativeLanguageOptions" :key="lang" :value="lang">
              {{ lang }}
            </option>
          </select>
        </label>
      </div>
    </article>

    <!-- AI Voice -->
    <article
      class="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-gutter-md cursor-pointer transition-colors duration-state-change"
      :class="
        playerStore.engine === 'piper'
          ? 'border-2 border-light-primary dark:border-dark-primary'
          : 'border border-light-outline-variant dark:border-dark-outline-variant'
      "
      @click="playerStore.setEngine('piper')"
    >
      <div class="flex items-center gap-gutter-sm">
        <Cpu
          class="w-4 h-4 shrink-0"
          :class="
            playerStore.engine === 'piper'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          "
        />
        <h3 class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
          AI Voice
        </h3>
      </div>

      <div
        v-show="playerStore.engine === 'piper'"
        class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
        @click.stop
      >
        <label class="flex flex-col gap-gutter-xs">
          <span
            class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Voice
          </span>
          <select
            v-model="playerStore.piperVoice"
            class="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-body text-body-sm py-gutter-xs px-gutter-sm focus:ring-light-primary dark:focus:ring-dark-primary"
          >
            <option v-for="meta in PIPER_VOICE_CATALOG" :key="meta.id" :value="meta.id">
              {{ meta.label }}
            </option>
          </select>
        </label>

        <div v-if="showPiperStatus" class="flex flex-col gap-gutter-xs">
          <span
            class="font-label text-label-sm flex items-center gap-gutter-xs min-w-0"
            :class="
              playerStore.piperStatus === 'error'
                ? 'text-light-error dark:text-dark-error'
                : playerStore.piperStatus === 'ready'
                  ? 'text-light-success dark:text-dark-success'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            "
          >
            <Loader2 v-if="isPiperBusy" class="w-3.5 h-3.5 shrink-0 animate-spin" />
            <AlertCircle
              v-else-if="playerStore.piperStatus === 'error'"
              class="w-3.5 h-3.5 shrink-0"
            />
            <CheckCircle2
              v-else-if="playerStore.piperStatus === 'ready'"
              class="w-3.5 h-3.5 shrink-0"
            />
            <span class="truncate">{{ playerStore.piperStatusText }}</span>
          </span>

          <div v-if="isPiperBusy" class="flex items-center gap-gutter-xs">
            <div
              class="flex-1 h-1.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden"
            >
              <div
                class="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all"
                :style="{ width: `${playerStore.piperProgress}%` }"
              ></div>
            </div>
            <span
              class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0"
            >
              {{ playerStore.piperProgress }}%
            </span>
          </div>
        </div>

        <div class="flex items-center gap-gutter-xs">
          <button
            type="button"
            :disabled="isPiperBusy || !playerStore.piperSupported"
            class="flex-1 px-gutter-sm py-gutter-xs rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm hover:opacity-90 disabled:opacity-50"
            @click="playerStore.initPiperModel()"
          >
            {{ isSelectedPiperCached ? 'Load' : 'Download' }}
          </button>
          <button
            v-if="isSelectedPiperCached"
            type="button"
            aria-label="Remove cached model"
            title="Remove cached model"
            class="inline-flex items-center justify-center w-8 h-7 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
            @click="playerStore.removeCachedPiperModel(playerStore.piperVoice)"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  </div>
</template>
