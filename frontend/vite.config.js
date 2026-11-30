import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

function detectLanIp() {
  const nets = os.networkInterfaces()
  const virtualPattern = /vmware|vmnet|virtualbox|vbox|vethernet|hyper-v|wsl|docker|bluetooth|loopback|tailscale|zerotier/i
  const candidates = []

  for (const [name, entries] of Object.entries(nets)) {
    for (const net of entries || []) {
      if (net.family !== 'IPv4' || net.internal || net.address.startsWith('169.254.')) continue
      candidates.push({ name, address: net.address, isVirtual: virtualPattern.test(name) })
    }
  }

  const real = candidates.find((c) => !c.isVirtual && /^(wi-?fi|wlan|ethernet)/i.test(c.name))
    || candidates.find((c) => !c.isVirtual)
    || candidates[0]

  return real?.address || ''
}

const frontendDir = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(frontendDir, '..')

/** When HTTPS is on 5174, listen on 5173 and redirect http://…:5173 → https://…:5174 */
function httpToHttpsRedirectPlugin(httpsPort, lanIp = '') {
  return {
    name: 'http-to-https-redirect',
    configureServer() {
      const redirectPort = httpsPort === 5174 ? 5173 : httpsPort - 1
      const server = http.createServer((req, res) => {
        const host = (req.headers.host || `localhost:${httpsPort}`).replace(/:\d+$/, '')
        const target = `https://${host}:${httpsPort}${req.url || '/'}`
        res.writeHead(302, { Location: target, 'Content-Type': 'text/html; charset=utf-8' })
        res.end(
          `<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0;url=${target}"></head>`
          + `<body><p>Redirecting to <a href="${target}">${target}</a></p></body></html>`,
        )
      })
      server.listen(redirectPort, '0.0.0.0', () => {
        const lan = lanIp ? `http://${lanIp}:${redirectPort}` : null
        // eslint-disable-next-line no-console
        console.log(`  HTTP redirect: http://localhost:${redirectPort} → https://localhost:${httpsPort}`)
        if (lan) {
          // eslint-disable-next-line no-console
          console.log(`  HTTP redirect: ${lan} → https://${lanIp}:${httpsPort}`)
        }
        // eslint-disable-next-line no-console
        console.log(`  Use HTTPS only: https://localhost:${httpsPort} (http://${lanIp || 'localhost'}:${httpsPort} = blank page)`)
      })
      return () => server.close()
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, '')
  const certPath = path.join(frontendDir, 'cert.pem')
  const keyPath = path.join(frontendDir, 'key.pem')
  const lanIp = env.DEV_LAN_IP?.trim() || detectLanIp()
  const wantHttps = env.DEV_HTTPS === 'true'
  const hasCertFiles = fs.existsSync(certPath) && fs.existsSync(keyPath)
  const useBasicSsl = wantHttps && !hasCertFiles
  const hasHttps = wantHttps
  const port = 5174

  return {
    envDir: rootDir,
    cacheDir: 'node_modules/.vite',
    plugins: [
      react(),
      tailwindcss(),
      ...(useBasicSsl ? [basicSsl({ name: 'attendance-dev', domains: ['localhost', '127.0.0.1', ...(lanIp ? [lanIp] : [])] })] : []),
      ...(hasHttps ? [httpToHttpsRedirectPlugin(port, lanIp)] : []),
    ],
    server: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      ...(hasCertFiles && wantHttps ? {
        https: {
          cert: fs.readFileSync(certPath),
          key: fs.readFileSync(keyPath),
        },
      } : {}),
      hmr: {
        protocol: hasHttps ? 'wss' : 'ws',
        clientPort: port,
      },
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
          xfwd: true,
        },
      },
    },
  }
})
