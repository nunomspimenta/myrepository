import { openDb } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
createApp(openDb(), { secureCookie: process.env.NODE_ENV === 'production' })
  .listen(port, host, () => console.log(`Hub do Departamento em http://${host}:${port}`));
