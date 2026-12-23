// P0 throwaway spike: serve the spike page and let it write PNGs and prompts into out/.
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const out = resolve(import.meta.dirname, 'out');

export default {
  root: import.meta.dirname,
  server: { host: '127.0.0.1', port: 4174, strictPort: true },
  plugins: [{
    name: 'p0-save',
    configureServer(server) {
      server.middlewares.use('/save', (request, response) => {
        const chunks = [];
        request.on('data', (chunk) => chunks.push(chunk));
        request.on('end', async () => {
          const { name, data } = JSON.parse(Buffer.concat(chunks).toString());
          if (!/^[\w.-]+\.(png|md|json)$/.test(name)) { response.statusCode = 400; return response.end(); }
          await writeFile(join(out, name), name.endsWith('.png') ? Buffer.from(data.split(',')[1], 'base64') : data);
          response.end('ok');
        });
      });
    },
  }],
};
