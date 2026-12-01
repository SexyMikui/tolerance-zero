// Intègre les modèles 3D du dossier models/ dans js/models-data.js (base64).
// Ainsi le jeu marche partout : site, double-clic sur index.html, .exe, .html unique.
// Usage, après avoir ajouté ou modifié un .glb dans models/ :  node tools/embed-models.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'models');
const out = ['/* Fichier généré par tools/embed-models.js — ne pas modifier à la main. */', 'window.TZ = window.TZ || {};', 'TZ.MODEL_DATA = {'];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()) {
  const key = path.basename(f, '.glb');
  const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
  out.push(`  ${JSON.stringify(key)}: 'data:model/gltf-binary;base64,${b64}',`);
  console.log(`${f} → TZ.MODEL_DATA[${JSON.stringify(key)}] (${(b64.length / 1024).toFixed(0)} Ko)`);
}
out.push('};');
fs.writeFileSync(path.join(root, 'js', 'models-data.js'), out.join('\n') + '\n');
console.log('OK : js/models-data.js');
