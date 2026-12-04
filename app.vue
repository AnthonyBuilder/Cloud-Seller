<script setup lang="ts">
// Idioma do documento acompanha o idioma escolhido/detectado (acessibilidade e SEO).
const { locale } = useLocale()
useHead({ htmlAttrs: { lang: locale } })
</script>

<template>
  <NuxtPage />
  <AppBottomNav />
</template>
