import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const port = Number(process.env.PORT || 8321)
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404)
    return res.end()
  }
  try {
    const data = await readFile('dist/index.html')
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(503)
    res.end('Run npm run build first.')
  }
}).listen(port, '127.0.0.1', () => console.log('Bytewing on http://127.0.0.1:' + port))
