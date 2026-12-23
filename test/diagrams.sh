#!/bin/sh
# Searches for better diagram layouts in parallel and keeps the best in src/diagrams.js.
# Usage: SEED=1 MUL=1 sh test/diagrams.sh <seconds per project> [ids...]   With 1 to 3 ids, every process works on all of them with its own seeds.
cd "$(dirname "$0")/.." || exit 1; D=$(mktemp -d); S=${1:-8}; shift; [ $# = 0 ] && set -- $(node -e "import('./src/lessons.js').then(m=>console.log(m.LESSONS.map(l=>l.id).join(' ')))"); B=${SEED:-0}
for g in 1 2 3 4 5 6; do mkdir "$D/$g"; L=""; n=0; for id in "$@"; do { [ $# -le 3 ] || [ $((n % 6 + 1)) = $g ]; } && L="$L $id"; n=$((n+1)); done; SEED=$((B * 6 + g)) OUT=$(cygpath -m "$D/$g" 2>/dev/null || echo "$D/$g") node test/diagrams.mjs "$S" $L > "$D/$g.txt" 2>&1 & done; wait; cat "$D"/*.txt | sort -k8 -n
OUT=$(cygpath -m "$D" 2>/dev/null || echo "$D") node --input-type=module -e "
import fs from 'node:fs';import {DIAGRAMS as O} from './src/diagrams.js';import {lessonDiagram} from './src/schematic.js';const b={};for(const g of [1,2,3,4,5,6])for(const f of fs.readdirSync(process.env.OUT+'/'+g))if(f.endsWith('.json')){const j=JSON.parse(fs.readFileSync(process.env.OUT+'/'+g+'/'+f));for(const k in j)if(!b[k]||j[k][0]<b[k][0])b[k]=j[k];}
for(const k in b)O[k]=b[k][1];const s=k=>JSON.stringify(k)+':'+JSON.stringify(O[k]);fs.writeFileSync('src/diagrams.js','// diagrams.js: symbol positions for each project, found by test/diagrams.sh. [part, x, y, orientation]\nconst DIAGRAMS = {\n'+Object.keys(O).map(s).join(',\n')+'\n};\nexport { DIAGRAMS };\n');console.log(Object.entries(b).map(([k,v])=>k+' '+v[0].toFixed(0)).join(', '));"
