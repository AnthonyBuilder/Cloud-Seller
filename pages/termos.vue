<script setup lang="ts">
const { t } = useT()
useHead(() => ({
  title: t('legal.termos.meta.title'),
  meta: [{ name: 'description', content: t('legal.termos.meta.description') }],
}))
const company = useCompany()
const trashDays = TRASH_RETENTION_DAYS
</script>

<template>
  <LegalPage
    :eyebrow="t('legal.termos.eyebrow')"
    :title="t('legal.termos.title')"
    :intro="t('legal.termos.intro')"
  >
    <h2>{{ t('legal.termos.s1.title') }}</h2>
    <p>{{ t('legal.termos.s1.p1a', { name: company.name, cnpj: company.cnpj }) }}<NuxtLink to="/privacidade">{{ t('legal.termos.s1.p1link') }}</NuxtLink>{{ t('legal.termos.s1.p1b') }}</p>

    <h2>{{ t('legal.termos.s2.title') }}</h2>
    <p>{{ t('legal.termos.s2.p1') }}</p>

    <h2>{{ t('legal.termos.s3.title') }}</h2>
    <p>{{ t('legal.termos.s3.p1') }}</p>
    <p>{{ t('legal.termos.s3.p2') }}</p>
    <p>{{ t('legal.termos.s3.p3') }}</p>

    <h2>{{ t('legal.termos.s4.title') }}</h2>
    <p>{{ t('legal.termos.s4.p1') }}</p>

    <h2>{{ t('legal.termos.s5.title') }}</h2>
    <p>{{ t('legal.termos.s5.p1') }}</p>

    <h2>{{ t('legal.termos.s6.title') }}</h2>
    <p>{{ t('legal.termos.s6.p1', { days: trashDays }) }}</p>

    <h2>{{ t('legal.termos.s7.title') }}</h2>
    <p>{{ t('legal.termos.s7.p1') }}</p>

    <h2>{{ t('legal.termos.s8.title') }}</h2>
    <p>{{ t('legal.termos.s8.p1') }}</p>

    <h2>{{ t('legal.termos.s9.title') }}</h2>
    <p>{{ t('legal.termos.s9.p1') }}</p>

    <h2>{{ t('legal.termos.s10.title') }}</h2>
    <p>{{ t('legal.termos.s10.p1') }}</p>

    <h2>{{ t('legal.termos.s11.title') }}</h2>
    <p>{{ t('legal.termos.s11.p1') }}</p>

    <h2>{{ t('legal.termos.s12.title') }}</h2>
    <p>{{ t('legal.termos.s12.p1a', { email: company.supportEmail }) }}<NuxtLink to="/contato">{{ t('legal.termos.s12.p1link') }}</NuxtLink>{{ t('legal.termos.s12.p1b') }}</p>
  </LegalPage>
</template>
