// Isolated M1 codec and schema bridge. No listener or production store.
import Fastify from 'fastify';
import {readFileSync} from 'node:fs';
import {exportSchemas} from '../../../apps/api/src/local/export-schema.ts';
import {validateImportGraph} from '../../../apps/api/src/local/import-graph.ts';
import {projectMarkdown} from '../../../apps/api/src/local/export-project.ts';
import {validateImage} from '../../../apps/api/src/local/image.ts';

const raw = readFileSync(0);
const mode = process.argv[2];
if (mode === 'image') {
  const {width,height,frames} = await validateImage(raw, process.argv[3]);
  process.stdout.write(JSON.stringify({width,height,frames}));
} else {
  const app = Fastify({bodyLimit:10*1024*1024,ajv:{customOptions:{removeAdditional:false,coerceTypes:false,useDefaults:false}}});
  for (const [name,schema] of Object.entries(exportSchemas)) app.addSchema({...schema,$id:name});
  app.post('/', {schema:{body:{$ref:'ExportBundle#'}}}, request => {
    validateImportGraph(request.body.payload);
    return mode === 'markdown' ? projectMarkdown(request.body.payload) : 'valid';
  });
  const result = await app.inject({method:'POST',url:'/',headers:{'content-type':'application/json'},payload:raw});
  await app.close();
  if (result.statusCode !== 200) process.exitCode = 1;
  else process.stdout.write(result.rawPayload);
}
