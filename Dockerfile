FROM node:22-alpine

WORKDIR /app

# Instalar dependencias desde el lock (reproducible y más rápido que npm install)
COPY package*.json ./
RUN npm ci --omit=dev

# Copiar el resto de la aplicación
COPY . .

# El servidor ya no escribe nada en disco (los textos y las fotos viven en
# Supabase), así que corre sin privilegios: si alguien lograra ejecutar algo
# dentro del contenedor, no es root y no puede modificar el código.
USER node

# Railway inyecta PORT en runtime; server.js lo lee con process.env.PORT
CMD ["node", "server.js"]
