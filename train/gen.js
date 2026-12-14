// The page's own planet generator, cut out of the built page (../index.html: run ../build.sh first).
const fs = require('fs');
const src = fs.readFileSync(process.env.PAGE || require('path').join(__dirname, '..', 'index.html'), 'utf8').split('\n');
const a = src.findIndex((l) => l.startsWith('const TAU = Math.PI * 2;'));
const b = src.findIndex((l) => l.startsWith('/* ---------- page state ---------- */'));
const code = src.slice(a, b).join('\n');
const location = { hash: '' }, document = {}, localStorage = {};
module.exports = new Function('location', 'document', 'localStorage', code + '\nreturn { genPlanet, M, KMAX, HW, TAU, SECTORS };')(location, document, localStorage);
