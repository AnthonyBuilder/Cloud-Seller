<script setup lang="ts">
const { t } = useT()

useHead({
  title: computed(() => t('marketing.how.meta.title')),
  meta: [{ name: 'description', content: computed(() => t('marketing.how.meta.description')) }],
})

const steps = [
  {
    number: '01',
    title: 'marketing.how.step1.title',
    description: 'marketing.how.step1.text',
    icon: 'share' as const,
  },
  {
    number: '02',
    title: 'marketing.how.step2.title',
    description: 'marketing.how.step2.text',
    icon: 'hard-drive' as const,
  },
  {
    number: '03',
    title: 'marketing.how.step3.title',
    description: 'marketing.how.step3.text',
    icon: 'cloud-upload' as const,
  },
]
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="content-hero page-wrap">
      <span class="eyebrow">{{ t('marketing.how.hero.eyebrow') }}</span>
      <h1>{{ t('marketing.how.hero.title1') }} <span>{{ t('marketing.how.hero.title2') }}</span></h1>
      <p>{{ t('marketing.how.hero.text') }}</p>
      <NuxtLink class="button button-primary" to="/register">{{ t('marketing.how.hero.cta') }} <IconSymbol name="arrow-right" /></NuxtLink>
    </section>

    <section class="content-section page-wrap" aria-labelledby="steps-title">
      <div class="content-section-heading">
        <span class="eyebrow">{{ t('marketing.how.start.eyebrow') }}</span>
        <h2 id="steps-title">{{ t('marketing.how.start.title') }}</h2>
      </div>
      <div class="steps-grid">
        <article v-for="step in steps" :key="step.number" class="info-card step-card">
          <div class="step-card-top">
            <span class="step-number">{{ step.number }}</span>
            <span class="info-card-icon"><IconSymbol :name="step.icon" /></span>
          </div>
          <h3>{{ t(step.title) }}</h3>
          <p>{{ t(step.description) }}</p>
        </article>
      </div>
    </section>

    <section class="content-note page-wrap">
      <div>
        <span class="eyebrow">{{ t('marketing.how.note.eyebrow') }}</span>
        <h2>{{ t('marketing.how.note.title') }}</h2>
        <p>{{ t('marketing.how.note.text') }}</p>
      </div>
      <NuxtLink class="button button-outline" to="/#planos">{{ t('marketing.how.note.cta') }} <IconSymbol name="arrow-right" /></NuxtLink>
    </section>

    <SiteFooter />
  </main>
</template>
