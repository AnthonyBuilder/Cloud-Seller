<script setup lang="ts">
const { t } = useT()

useHead({
  title: computed(() => t('marketing.contact.meta.title')),
  meta: [{ name: 'description', content: computed(() => t('marketing.contact.meta.description')) }],
})

const supportEmail = 'cloudseller@icloud.com'
const mailtoHref = computed(() => `mailto:${supportEmail}?subject=${encodeURIComponent(t('marketing.contact.mailSubject'))}`)
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="contact-panel page-wrap">
      <span class="eyebrow">{{ t('marketing.contact.eyebrow') }}</span>
      <h1>{{ t('marketing.contact.title') }}</h1>
      <p>{{ t('marketing.contact.text') }}</p>
      <a class="contact-email" :href="mailtoHref">
        {{ supportEmail }}
      </a>
      <a class="button button-primary" :href="mailtoHref">
        {{ t('marketing.contact.cta') }} <IconSymbol name="arrow-right" />
      </a>
      <p class="contact-response-note">{{ t('marketing.contact.note') }}</p>
    </section>

    <SiteFooter />
  </main>
</template>
