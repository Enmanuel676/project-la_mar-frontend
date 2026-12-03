import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// `base` por defecto es la ruta de GitHub Pages. Para el servidor (raíz del
// dominio) se compila con `npm run build:server`, que equivale a
// `vite build --base=/` y respeta .env.production (VITE_API_URL).
export default defineConfig({
  plugins: [react()],
  base: '/project-la_mar-frontend/',
})
