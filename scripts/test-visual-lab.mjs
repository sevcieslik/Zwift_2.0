// Offline regression guard for the r170 WebGPU dark-material failure.
// This checks module identity and node-light registration, not GPU rendering.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root,'public/visual-lab/index.html'),'utf8');
const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function bundleFor(renderer) {
  let imports;
  const document = {
    createElement: type => { assert.equal(type,'script');return {}; },
    head: { appendChild: m => { assert.equal(m.type,'importmap');imports=JSON.parse(m.textContent).imports; } }
  };
  vm.runInNewContext(bootstrap,{document,location:{search:'?renderer='+renderer},URLSearchParams});
  assert.equal(imports['three/addons/'],'/vendor/three/examples/jsm/');
  return imports.three;
}
assert.equal(bundleFor('webgl'),'/vendor/three/build/three.module.min.js');
assert.equal(bundleFor('webgpu'),'/vendor/three/build/three.webgpu.js');
const load = url => import(pathToFileURL(path.join(root,url.replace('/vendor/','node_modules/'))));
globalThis.self=globalThis;
const gl=await load(bundleFor('webgl')), gpu=await load(bundleFor('webgpu'));
const renderer=new gpu.WebGPURenderer({canvas:{style:{}}});
assert.notEqual(gl.HemisphereLight,gpu.HemisphereLight);
assert.equal(renderer.library.getLightNodeClass(gl.HemisphereLight),null);
for(const type of ['HemisphereLight','DirectionalLight']){
  assert.ok(renderer.library.getLightNodeClass(gpu[type]),type+' must resolve in WebGPU');
}
const loaderSource=fs.readFileSync(path.join(root,'node_modules/three/examples/jsm/loaders/GLTFLoader.js'),'utf8');
const loaderImports=loaderSource.match(/import\s*\{([\s\S]*?)\}\s*from\s*'three';/)[1].split(',').map(s=>s.trim()).filter(Boolean);
for(const symbol of loaderImports) {
  assert.ok(symbol in gpu,'GLTFLoader symbol must resolve: '+symbol);
}
const source=fs.readFileSync(path.join(root,'public/visual-lab/lab.js'),'utf8');
assert.ok(source.includes('new THREE.WebGPURenderer'));
assert.ok(!source.includes("import('/vendor/three/build/three.webgpu.js')"));
console.log('PASS — unified module imports, WebGPU light registration and GLTFLoader exports');
