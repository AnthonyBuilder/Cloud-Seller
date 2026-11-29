<script setup lang="ts">
const { t } = useT()

useHead({
  title: computed(() => t('marketing.security.meta.title')),
  meta: [{ name: 'description', content: computed(() => t('marketing.security.meta.description')) }],
})

const protections = [
  {
    title: 'marketing.security.p1.title',
    description: 'marketing.security.p1.text',
    icon: 'shield' as const,
  },
  {
    title: 'marketing.security.p2.title',
    description: 'marketing.security.p2.text',
    icon: 'folder' as const,
  },
  {
    title: 'marketing.security.p3.title',
    description: 'marketing.security.p3.text',
    icon: 'clock' as const,
  },
]
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="content-hero page-wrap">
      <span class="eyebrow">{{ t('marketing.security.hero.eyebrow') }}</span>
      <h1>{{ t('marketing.security.hero.title1') }} <span>{{ t('marketing.security.hero.title2') }}</span></h1>
      <p>{{ t('marketing.security.hero.text') }}</p>
    </section>

    <section class="content-section page-wrap" aria-labelledby="security-title">
      <div class="content-section-heading">
        <span class="eyebrow">{{ t('marketing.security.section.eyebrow') }}</span>
        <h2 id="security-title">{{ t('marketing.security.section.title') }}</h2>
      </div>
      <div class="info-grid">
        <article v-for="item in protections" :key="item.title" class="info-card">
          <span class="info-card-icon"><IconSymbol :name="item.icon" /></span>
          <h3>{{ t(item.title) }}</h3>
          <p>{{ t(item.description) }}</p>
        </article>
      </div>
    </section>

    <section class="content-note page-wrap security-note">
      <div>
        <span class="eyebrow">{{ t('marketing.security.note.eyebrow') }}</span>
        <h2>{{ t('marketing.security.note.title') }}</h2>
        <p>{{ t('marketing.security.note.text') }}</p>
      </div>
      <NuxtLink class="button button-outline" to="/contato">{{ t('marketing.security.note.cta') }} <IconSymbol name="arrow-right" /></NuxtLink>
    </section>

    <SiteFooter />
  </main>
</template>
