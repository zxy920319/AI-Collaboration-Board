import {readFileSync,writeFileSync} from 'node:fs';
const source=new URL('../../../AI-Collaboration-Board-Docs/contracts/openapi.json',import.meta.url),target=new URL('../src/local/export-schema.ts',import.meta.url),schemas=JSON.parse(readFileSync(source,'utf8')).components.schemas,graph={};
function visit(name){if(Object.hasOwn(graph,name))return;if(!Object.hasOwn(schemas,name))throw Error('Missing export schema '+name);graph[name]=schemas[name];walk(schemas[name]);}
function walk(value){if(Array.isArray(value)){for(const child of value)walk(child);}else if(value&&typeof value==='object'){if(value.$ref){if(!value.$ref.startsWith('#/components/schemas/'))throw Error('Unsupported schema reference');visit(value.$ref.slice('#/components/schemas/'.length));}for(const child of Object.values(value))walk(child);}}
function runtime(value){if(Array.isArray(value))return value.map(runtime);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,key==='$ref'?v.slice('#/components/schemas/'.length)+'#':runtime(v)]));return value;}
for(const name of ['ExportBundle','ExportBundleResponse','ImportPreviewRequest','ImportApplyRequest','ImportPreview','ImportApplied','ImportPreviewResponse','ImportAppliedResponse'])if(schemas[name])visit(name);
const text='// Strict logical schema2 graph. Static copy of the documented export/import contracts.\nexport const exportSchemas:Record<string,object>='+JSON.stringify(runtime(graph),null,2)+';\n';
if(process.argv.includes('--check')){if(readFileSync(target,'utf8').replaceAll('\r\n','\n')!==text)throw Error('Stale export schema graph');}
else writeFileSync(target,text);
console.log('Export schema graph '+Object.keys(graph).length+' definitions '+(process.argv.includes('--check')?'verified.':'synchronized.'));
