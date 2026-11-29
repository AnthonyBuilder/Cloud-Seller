<script setup lang="ts">
const { t } = useT()

useHead({
  title: computed(() => t('marketing.backup.meta.title')),
  meta: [{ name: 'description', content: computed(() => t('marketing.backup.meta.description')) }],
})

const config = useRuntimeConfig()
const base = String(config.public.desktopDownloadBase).replace(/\/$/, '')
const releasesUrl = String(config.public.desktopReleasesUrl)

const downloads = [
  { os: 'Windows', detail: 'marketing.backup.os.windows.detail', file: 'Cloud-Seller-Backup-Setup.exe', note: 'marketing.backup.os.windows.note' },
  { os: 'macOS', detail: 'marketing.backup.os.macos.detail', file: 'Cloud-Seller-Backup.dmg', note: 'marketing.backup.os.macos.note' },
  { os: 'Linux', detail: 'marketing.backup.os.linux.detail', file: 'Cloud-Seller-Backup.AppImage', note: 'marketing.backup.os.linux.note' },
].map(item => ({ ...item, href: `${base}/${item.file}` }))
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="content-hero page-wrap">
      <span class="eyebrow">{{ t('marketing.backup.hero.eyebrow') }}</span>
      <h1>{{ t('marketing.backup.hero.title1') }} <span>{{ t('marketing.backup.hero.title2') }}</span></h1>
      <p>{{ t('marketing.backup.hero.text') }}</p>
    </section>

    <section class="backup-downloads page-wrap" aria-labelledby="download-title">
      <h2 id="download-title" class="sr-only">{{ t('marketing.backup.download.title') }}</h2>
      <article v-for="item in downloads" :key="item.os" class="backup-download-card">
        <h3>{{ item.os }}</h3>
        <p>{{ t(item.detail) }}</p>
        <a class="button button-primary" :href="item.href" rel="noopener">
          {{ t('marketing.backup.download.cta', { os: item.os }) }} <IconSymbol name="arrow-right" />
        </a>
        <small>{{ t(item.note) }}</small>
      </article>
    </section>
    <p class="backup-all page-wrap">
      {{ t('marketing.backup.all.question') }} <a :href="releasesUrl" rel="noopener">{{ t('marketing.backup.all.link') }}</a>.
    </p>

    <section class="backup-steps page-wrap" aria-labelledby="steps-title">
      <h2 id="steps-title">{{ t('marketing.backup.setup.title') }}</h2>
      <ol>
        <li><strong>{{ t('marketing.backup.setup.1.lead') }}</strong> {{ t('marketing.backup.setup.1.text') }}</li>
        <li><strong>{{ t('marketing.backup.setup.2.lead') }}</strong> {{ t('marketing.backup.setup.2.text') }}</li>
        <li><strong>{{ t('marketing.backup.setup.3.lead') }}</strong> {{ t('marketing.backup.setup.3.text') }}</li>
      </ol>
    </section>

    <section class="backup-details page-wrap" aria-labelledby="details-title">
      <h2 id="details-title">{{ t('marketing.backup.details.title') }}</h2>
      <ul>
        <li><strong>{{ t('marketing.backup.details.day.lead') }}</strong> {{ t('marketing.backup.details.day.text') }}</li>
        <li><strong>{{ t('marketing.backup.details.night.lead') }}</strong> {{ t('marketing.backup.details.night.text') }}</li>
        <li><strong>{{ t('marketing.backup.details.history.lead') }}</strong> {{ t('marketing.backup.details.history.text') }}</li>
        <li><strong>{{ t('marketing.backup.details.restore.lead') }}</strong> {{ t('marketing.backup.details.restore.text') }}</li>
        <li><strong>{{ t('marketing.backup.details.off.lead') }}</strong> {{ t('marketing.backup.details.off.text') }}</li>
      </ul>
      <p class="backup-note">
        {{ t('marketing.backup.details.note') }}
      </p>
    </section>

    <section class="backup-details page-wrap" aria-labelledby="warning-title">
      <h2 id="warning-title">{{ t('marketing.backup.warning.title') }}</h2>
      <p>
        {{ t('marketing.backup.warning.text') }}
      </p>
    </section>

    <section class="content-note page-wrap">
      <div>
        <span class="eyebrow">{{ t('marketing.backup.note.eyebrow') }}</span>
        <h2>{{ t('marketing.backup.note.title') }}</h2>
        <p>{{ t('marketing.backup.note.text') }}</p>
      </div>
      <NuxtLink class="button button-primary" to="/register">{{ t('marketing.backup.note.cta') }} <IconSymbol name="arrow-right" /></NuxtLink>
    </section>

    <SiteFooter />
  </main>
</template>
