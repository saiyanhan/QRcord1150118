import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    host: '0.0.0.0', // 👈 關鍵：這行讓 Vite 監聽所有 IP，手機才連得到
    port: 5173      // 👈 這是你目前前端使用的連接埠
  }
})