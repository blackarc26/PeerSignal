import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { researchApi } from './vite-plugin-research'

export default defineConfig({
  plugins: [react(), tailwindcss(), researchApi()],
  server: {
    // The scraper writes data files inside Twitter_insights (under the project
    // root). Without this, every write triggers a full page reload and wipes
    // the live tracker. Ignore the whole pipeline folder.
    watch: { ignored: ['**/Twitter_insights/**'] },
  },
})
