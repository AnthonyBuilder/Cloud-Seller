<script setup lang="ts">
const { t } = useT()

useHead({
  title: computed(() => t('marketing.about.meta.title')),
  meta: [{ name: 'description', content: computed(() => t('marketing.about.meta.description')) }],
})
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="content-hero page-wrap">
      <span class="eyebrow">{{ t('marketing.about.hero.eyebrow') }}</span>
      <h1>{{ t('marketing.about.hero.title1') }} <span>{{ t('marketing.about.hero.title2') }}</span></h1>
      <p>{{ t('marketing.about.hero.text') }}</p>
    </section>

    <section class="about-story page-wrap">
      <article class="about-copy">
        <span class="eyebrow">{{ t('marketing.about.story.eyebrow') }}</span>
        <h2>{{ t('marketing.about.story.title') }}</h2>
        <p>{{ t('marketing.about.story.p1') }}</p>
        <p>{{ t('marketing.about.story.p2') }}</p>
      </article>
      <aside class="about-highlight">
        <span class="info-card-icon"><IconSymbol name="cloud-check" /></span>
        <h3>{{ t('marketing.about.highlight.title') }}</h3>
        <p>{{ t('marketing.about.highlight.text') }}</p>
        <NuxtLink class="text-link" to="/como-funciona">{{ t('marketing.about.highlight.link') }} <IconSymbol name="arrow-right" /></NuxtLink>
      </aside>
    </section>

    <section class="content-note page-wrap">
      <div>
        <span class="eyebrow">{{ t('marketing.about.note.eyebrow') }}</span>
        <h2>{{ t('marketing.about.note.title') }}</h2>
        <p>{{ t('marketing.about.note.text') }}</p>
      </div>
      <NuxtLink class="button button-primary" to="/#planos">{{ t('marketing.about.note.cta') }} <IconSymbol name="arrow-right" /></NuxtLink>
    </section>

    <SiteFooter />
  </main>
</template>
