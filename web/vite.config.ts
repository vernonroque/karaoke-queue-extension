import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { publicEnv } from '../public-env';

export default defineConfig({ plugins: [react()], define: publicEnv() });
