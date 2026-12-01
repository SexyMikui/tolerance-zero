// Fabrique « Dead-By-Castells.html » : tout le jeu (Three.js compris) dans un seul fichier à ouvrir d'un double-clic.
// Usage : node desktop/build-single-html.js   (depuis la racine du dépôt)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  const code = fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script>/* ${src} */\n${code}\n</script>`;
});
const out = path.join(__dirname, 'Dead-By-Castells.html');
fs.writeFileSync(out, html);
console.log('OK : ' + out + ' (' + (fs.statSync(out).size / 1048576).toFixed(1) + ' Mo)');
