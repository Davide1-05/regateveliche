FROM node:20-alpine

WORKDIR /app

# Installa le dipendenze
COPY package*.json ./
RUN npm install

# Copia i sorgenti del frontend
COPY . .

# Esponi la porta 5173 richiesta da Traefik nel compose
EXPOSE 5173

# Avvia il dev server di Vite accessibile dalla rete Docker
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]