// Serves a production build of the frontend with the SPA fallback, for the browser walkthrough.
// Usage: node e2e/serve.js frontend/build 3000
const express = require('express');
const path = require('path');

const dir = path.resolve(process.argv[2] || 'frontend/build');
const app = express();
app.use(express.static(dir));
app.get('*', (req, res) => res.sendFile(path.join(dir, 'index.html')));
app.listen(Number(process.argv[3] || 3000), () => console.log(`serving ${dir}`));
