import { readFile,writeFile,mkdir } from 'node:fs/promises'
import ts from 'typescript'
await mkdir('.local-tools',{recursive:true})
for(const name of ['pushPolicy','pushServer']){
 const source=await readFile('lib/'+name+'.ts','utf8')
 const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace("'./pushPolicy'","'./pushPolicy.mjs'")
 await writeFile('.local-tools/'+name+'.mjs',compiled)
}
console.log('Built the same dispatcher for local scheduler verification; no secrets in generated code.')
