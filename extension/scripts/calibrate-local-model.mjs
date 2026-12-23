// Calibrates the browser model (T22) on docs/qa/dataset.csv: node scripts/calibrate-local-model.mjs <repo root> <out.json>.
// The limits in src/ai/semanticMatcher.ts come from its output.
import { readFileSync, writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
const root = process.argv[2];
const raw = JSON.parse(readFileSync(root + "/docs/rules/seed-rules.json", "utf8")); const rules = Array.isArray(raw) ? raw : (raw.items ?? raw.rules);
const csv = readFileSync(root + "/docs/qa/dataset.csv", "utf8");
// tiny CSV parser
function parse(s){const rows=[];let r=[],f="",q=false;for(let i=0;i<s.length;i++){const c=s[i];if(q){if(c=='"'){if(s[i+1]=='"'){f+='"';i++}else q=false}else f+=c}else if(c=='"')q=true;else if(c==','){r.push(f);f=""}else if(c=='\n'){r.push(f);rows.push(r);r=[];f=""}else if(c!='\r')f+=c}if(f||r.length){r.push(f);rows.push(r)}return rows}
const [head,...rows]=parse(csv); const H=Object.fromEntries(head.map((h,i)=>[h,i]));
const data=rows.filter(r=>r.length>3).map(r=>({id:r[H.id],text:r[H.text],flag:r[H.should_be_flagged]==="yes",cat:r[H.expected_rule],lang:r[H.language]}));
const embed = await pipeline("feature-extraction","Xenova/multilingual-e5-small",{dtype:"q8"});
const vec=async(t)=>(await embed("query: "+t,{pooling:"mean",normalize:true})).data;
const anchors=[];
for(const r of rules) for(const l of ["he","en"]) for(const p of r.patternsByLanguage?.[l]??[]) anchors.push({rule:r.ruleId,cat:r.category,sev:r.severity,v:await vec(p.replace(/\*/g,""))});
console.error("anchors",anchors.length);
const out=[];
for(const d of data){const v=await vec(d.text);let best=null;for(const a of anchors){let s=0;for(let i=0;i<v.length;i++)s+=v[i]*a.v[i];if(!best||s>best.s)best={s,rule:a.rule,cat:a.cat}}out.push({...d,score:best.s,rule:best.rule,pcat:best.cat})}
writeFileSync(process.argv[3],JSON.stringify(out));
