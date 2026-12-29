// Reproducible initial-state teaching diagrams, rendered from the same model as the UI.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { LAB_IDS, initialLab } from '../src/rulebook/light-lab/model.ts';
import { labDiagram } from '../src/rulebook/light-lab/diagram.ts';

await mkdir('public/rulebook/light-lab', { recursive: true });
for (const id of LAB_IDS) {
  const path = 'public/rulebook/light-lab/' + id.toLowerCase() + '.webp';
  await sharp(Buffer.from(labDiagram(initialLab(id))), { density: 96 })
    .webp({ quality: 85 }).toFile(path);
  console.log(path);
}
