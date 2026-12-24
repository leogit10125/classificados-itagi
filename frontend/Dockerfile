FROM node:26.14.0-alpine3.24

WORKDIR /app

COPY package*.json ./

RUN npm ci --legacy-peer-deps --include=dev

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev"]