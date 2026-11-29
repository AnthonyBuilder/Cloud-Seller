# Traduções

Idiomas: `pt-BR` (Brasil), `en-US` (EUA e resto do mundo) e `en-GB` (Europa, preços em EUR).

- Mensagens planas por área: `locales/<idioma>/<area>.ts` (`common`, `marketing`, `auth`, `billing`, `dashboard`, `legal`).
- Chaves `area.secao.nome`; parâmetros `{nome}`; plurais com `chave.one` / `chave.other` e `tp('chave', n)`.
- `en-GB` só precisa das diferenças em relação a `en-US` (o resto é herdado).
- Nos componentes: `const { t, tp, locale } = useT()`.
- Para adicionar um idioma: criar a pasta, registrar em `locales/index.ts` e em `utils/locale.ts`.
