import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './', // මේක අනිවාර්යයෙන්ම මෙන්න මෙහෙම දාන්න ඕනේ!
})