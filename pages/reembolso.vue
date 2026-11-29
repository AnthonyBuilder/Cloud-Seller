<script setup lang="ts">
const { t } = useT()
useHead(() => ({
  title: t('legal.reembolso.meta.title'),
  meta: [{ name: 'description', content: t('legal.reembolso.meta.description') }],
}))
const company = useCompany()
</script>

<template>
  <LegalPage
    :eyebrow="t('legal.reembolso.eyebrow')"
    :title="t('legal.reembolso.title')"
    :intro="t('legal.reembolso.intro')"
  >
    <h2>{{ t('legal.reembolso.s1.title') }}</h2>
    <p>{{ t('legal.reembolso.s1.p1') }}</p>

    <h2>{{ t('legal.reembolso.s2.title') }}</h2>
    <p>{{ t('legal.reembolso.s2.p1', { email: company.supportEmail }) }}</p>

    <h2>{{ t('legal.reembolso.s3.title') }}</h2>
    <p>{{ t('legal.reembolso.s3.p1') }}</p>

    <h2>{{ t('legal.reembolso.s4.title') }}</h2>
    <p>{{ t('legal.reembolso.s4.p1', { email: company.supportEmail }) }}</p>

    <h2>{{ t('legal.reembolso.s5.title') }}</h2>
    <p>{{ t('legal.reembolso.s5.p1') }}</p>

    <h2>{{ t('legal.reembolso.s6.title') }}</h2>
    <p>{{ t('legal.reembolso.s6.p1a') }}<NuxtLink to="/termos">{{ t('legal.reembolso.s6.p1link') }}</NuxtLink>{{ t('legal.reembolso.s6.p1b') }}</p>
  </LegalPage>
</template>
