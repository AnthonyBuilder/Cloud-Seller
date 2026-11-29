const fs = require('node:fs')
const path = require('node:path')

function readEnvFile(filename) {
  const filePath = path.join(__dirname, '..', filename)
  if (!fs.existsSync(filePath)) return {}

  return fs.readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .reduce((values, line) => {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/)
      if (!match) return values
      const value = (match[2] || '').trim().replace(/^(['"])(.*)\1$/, '$2')
      values[match[1]] = value
      return values
    }, {})
}

const env = {
  ...readEnvFile('.env'),
  ...readEnvFile('.env.local'),
}

const redirectUrl = env.CLOUD_SELLER_SERVER_URL
  || env.NUXT_PUBLIC_APP_URL
  || env.NUXT_PUBLIC_COGNITO_REDIRECT_URI
const serverUrl = process.env.CLOUD_SELLER_SERVER_URL
  || redirectUrl
if (!serverUrl) {
  throw new Error('Defina CLOUD_SELLER_SERVER_URL ou NUXT_PUBLIC_APP_URL antes de gerar o instalador.')
}

const parsed = new URL(serverUrl)
if (!['https:', 'http:'].includes(parsed.protocol)) {
  throw new Error('CLOUD_SELLER_SERVER_URL precisa usar HTTPS (ou HTTP para localhost).')
}
if (parsed.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
  throw new Error('Instaladores de produção exigem HTTPS.')
}

fs.writeFileSync(
  path.join(__dirname, 'app-config.json'),
  JSON.stringify({ serverUrl: parsed.origin }, null, 2),
)
