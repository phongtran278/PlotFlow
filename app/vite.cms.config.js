import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({plugins:[react()],root:resolve(import.meta.dirname,'cms-admin'),base:'/admin/',publicDir:false,build:{outDir:resolve(import.meta.dirname,'../services/cms-api/dist'),emptyOutDir:true}});
