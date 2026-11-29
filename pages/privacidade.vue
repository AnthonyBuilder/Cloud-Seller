<script setup lang="ts">
const { t } = useT()
useHead(() => ({
  title: t('legal.privacidade.meta.title'),
  meta: [{ name: 'description', content: t('legal.privacidade.meta.description') }],
}))
const company = useCompany()
const trashDays = TRASH_RETENTION_DAYS
</script>

<template>
  <LegalPage
    :eyebrow="t('legal.privacidade.eyebrow')"
    :title="t('legal.privacidade.title')"
    :intro="t('legal.privacidade.intro')"
  >
    <h2>{{ t('legal.privacidade.s1.title') }}</h2>
    <p>{{ t('legal.privacidade.s1.p1', { name: company.name, cnpj: company.cnpj, address: company.address, email: company.dpoEmail }) }}</p>

    <h2>{{ t('legal.privacidade.s2.title') }}</h2>
    <ul>
      <li><strong>{{ t('legal.privacidade.s2.i1.label') }}</strong>{{ t('legal.privacidade.s2.i1.text') }}</li>
      <li><strong>{{ t('legal.privacidade.s2.i2.label') }}</strong>{{ t('legal.privacidade.s2.i2.text') }}</li>
      <li><strong>{{ t('legal.privacidade.s2.i3.label') }}</strong>{{ t('legal.privacidade.s2.i3.text') }}</li>
      <li><strong>{{ t('legal.privacidade.s2.i4.label') }}</strong>{{ t('legal.privacidade.s2.i4.text') }}</li>
      <li><strong>{{ t('legal.privacidade.s2.i5.label') }}</strong>{{ t('legal.privacidade.s2.i5.text') }}</li>
      <li><strong>{{ t('legal.privacidade.s2.i6.label') }}</strong>{{ t('legal.privacidade.s2.i6.text') }}</li>
    </ul>

    <h2>{{ t('legal.privacidade.s3.title') }}</h2>
    <ul>
      <li>{{ t('legal.privacidade.s3.i1') }}</li>
      <li>{{ t('legal.privacidade.s3.i2') }}</li>
      <li>{{ t('legal.privacidade.s3.i3') }}</li>
      <li>{{ t('legal.privacidade.s3.i4') }}</li>
      <li>{{ t('legal.privacidade.s3.i5') }}</li>
    </ul>
    <p>{{ t('legal.privacidade.s3.p1') }}</p>

    <h2>{{ t('legal.privacidade.s4.title') }}</h2>
    <p>{{ t('legal.privacidade.s4.p1') }}</p>

    <h2>{{ t('legal.privacidade.s5.title') }}</h2>
    <p>{{ t('legal.privacidade.s5.p1') }}</p>

    <h2>{{ t('legal.privacidade.s6.title') }}</h2>
    <p>{{ t('legal.privacidade.s6.p1a', { days: trashDays }) }}<NuxtLink to="/termos">{{ t('legal.privacidade.s6.p1link') }}</NuxtLink>{{ t('legal.privacidade.s6.p1b') }}</p>

    <h2>{{ t('legal.privacidade.s7.title') }}</h2>
    <p>{{ t('legal.privacidade.s7.p1') }}</p>

    <h2>{{ t('legal.privacidade.s8.title') }}</h2>
    <p>{{ t('legal.privacidade.s8.p1', { email: company.dpoEmail }) }}</p>
    <p v-if="t('legal.privacidade.s8.gdpr')">{{ t('legal.privacidade.s8.gdpr') }}</p>

    <h2>{{ t('legal.privacidade.s9.title') }}</h2>
    <p>{{ t('legal.privacidade.s9.p1a') }}<code>cs_currency</code>{{ t('legal.privacidade.s9.p1b') }}<code>cs_interval</code>{{ t('legal.privacidade.s9.p1c') }}</p>

    <h2>{{ t('legal.privacidade.s10.title') }}</h2>
    <p>{{ t('legal.privacidade.s10.p1') }}</p>

    <h2>{{ t('legal.privacidade.s11.title') }}</h2>
    <p>{{ t('legal.privacidade.s11.p1') }}</p>
  </LegalPage>
</template>
