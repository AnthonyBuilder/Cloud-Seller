<script setup lang="ts">
const company = useCompany()
const { t } = useT()
</script>

<template>
  <footer class="site-footer page-wrap">
    <div class="footer-main">
      <NuxtLink class="brand footer-brand" to="/" :aria-label="t('marketing.footer.homeLabel')">
        <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
        <span>cloud seller<span class="brand-dot">.</span></span>
      </NuxtLink>
      <p>{{ t('marketing.footer.tagline') }}</p>
    </div>
    <nav class="footer-links" :aria-label="t('marketing.footer.linksLabel')">
      <NuxtLink to="/como-funciona">{{ t('marketing.footer.howItWorks') }}</NuxtLink>
      <NuxtLink to="/seguranca">{{ t('marketing.footer.security') }}</NuxtLink>
      <NuxtLink to="/sobre">{{ t('marketing.footer.about') }}</NuxtLink>
      <NuxtLink to="/backup">{{ t('marketing.footer.backup') }}</NuxtLink>
      <NuxtLink to="/contato">{{ t('marketing.footer.contact') }}</NuxtLink>
      <NuxtLink to="/login">{{ t('marketing.footer.signIn') }}</NuxtLink>
    </nav>
    <nav class="footer-links footer-legal-links" :aria-label="t('marketing.footer.legalLabel')">
      <NuxtLink to="/termos">{{ t('marketing.footer.terms') }}</NuxtLink>
      <NuxtLink to="/privacidade">{{ t('marketing.footer.privacy') }}</NuxtLink>
      <NuxtLink to="/reembolso">{{ t('marketing.footer.refund') }}</NuxtLink>
    </nav>
    <span class="footer-copyright">
      {{ t('marketing.footer.copyright') }}
      <template v-if="company.configured"> {{ t('marketing.footer.company', { name: company.name, cnpj: company.cnpj }) }}</template>
    </span>
  </footer>
</template>
