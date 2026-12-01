// garde uniquement le squelette et les animations (supprime maillages, matériaux, textures)
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
const [inp, out] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(inp);
const root = doc.getRoot();
for (const n of root.listNodes()) { n.setMesh(null); n.setSkin(null); }
for (const m of root.listMeshes()) m.dispose();
for (const s of root.listSkins()) s.dispose();
await doc.transform(prune());
await io.write(out, doc);
