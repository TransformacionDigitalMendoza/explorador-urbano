import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { alquileresProxy } from './vite.alquileres';

export default defineConfig({
  plugins: [
    react(),
    alquileresProxy(),
  ],
});