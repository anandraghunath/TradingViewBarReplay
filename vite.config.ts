import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

function dataApiPlugin(): Plugin {
    return {
        name: 'data-api',
        configureServer(server) {
            server.middlewares.use('/api/files', (req, res) => {
                const dataPath = path.resolve(process.cwd(), 'data')
                if (!fs.existsSync(dataPath)) {
                    fs.mkdirSync(dataPath)
                }
                res.setHeader('Content-Type', 'application/json')

                if (req.method === 'GET') {
                    const files = fs.readdirSync(dataPath).filter(f => f.endsWith('.txt'))
                    res.end(JSON.stringify(files))
                } else if (req.method === 'POST') {
                    let body = ''
                    req.on('data', chunk => { body += chunk.toString() })
                    req.on('end', () => {
                        try {
                            const { filename, content } = JSON.parse(body)
                            fs.writeFileSync(path.join(dataPath, filename), content)
                            res.end(JSON.stringify({ success: true }))
                        } catch (e: any) {
                            res.statusCode = 400
                            res.end(JSON.stringify({ error: e.message }))
                        }
                    })
                }
            })

            server.middlewares.use('/api/file-content', (req, res) => {
                const url = new URL(req.url!, `http://${req.headers.host}`)
                const dataPath = path.resolve(process.cwd(), 'data')
                const filename = url.searchParams.get('name')
                if (filename && fs.existsSync(path.join(dataPath, filename))) {
                    const content = fs.readFileSync(path.join(dataPath, filename), 'utf8')
                    res.setHeader('Content-Type', 'text/plain')
                    res.end(content)
                } else {
                    res.statusCode = 404
                    res.end('Not found')
                }
            })
        }
    }
}

// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), tailwindcss(), dataApiPlugin()],
})

