<script setup lang="ts">
defineProps<{ title: string; eyebrow: string; intro: string }>()
const company = useCompany()
const { t, locale } = useT()
const updatedLabel = computed(() =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(LEGAL_UPDATED_ISO)),
)
const termsVersion = TERMS_VERSION
</script>

<template>
  <main class="site-content-page">
    <SiteHeader />

    <section class="content-hero page-wrap">
      <span class="eyebrow">{{ eyebrow }}</span>
      <h1>{{ title }}</h1>
      <p>{{ intro }}</p>
      <p class="legal-meta">{{ t('legal.updated', { date: updatedLabel, version: termsVersion }) }}</p>
    </section>

    <section class="legal-body page-wrap">
      <p v-if="locale !== 'pt-BR'" class="legal-draft" role="note">{{ t('legal.translationNotice') }}</p>
      <p v-if="company.isDraft" class="legal-draft" role="note">
        {{ t('legal.draftNotice') }}
      </p>
      <slot />
      <p class="legal-contact">
        {{ t('legal.contact.company', { name: company.name, cnpj: company.cnpj, address: company.address }) }}<br />
        {{ t('legal.contact.label', { email: company.supportEmail }) }}
      </p>
    </section>

    <SiteFooter />
  </main>
</template>
