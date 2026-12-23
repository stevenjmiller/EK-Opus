#!/bin/sh
# Runs every test group side by side. Usage: sh test/all.sh
cd "$(dirname "$0")/.." || exit 1; D=$(mktemp -d); set -- $(node -e "import('./src/lessons.js').then(m=>console.log(m.LESSONS.map(l=>l.id).join(' ')))")
g() { n=$1; shift; timeout 90 "$@" > "$D/$n.txt" 2>&1 || echo "EXIT $? $n" >> "$D/$n.txt"; }
g a node test/lessons.test.mjs $1 $2 $3 $4 $5 $6 $7 $8 & g b node test/lessons.test.mjs $9 ${10} ${11} ${12} ${13} & g c node test/lessons.test.mjs ${14} ${15} ${16} ${17} ${18} & g d node test/lessons.test.mjs ${19} ${20} ${21} ${22} ${23} & g e node test/lessons.test.mjs ${24} ${25} ${26} ${27} ${28} ${29} ${30} & g f node test/physics.test.mjs & g h node test/sketch.test.mjs & g i node test/jac.mjs & g j node test/diagcheck.mjs & g k node test/disable.test.mjs & wait
cat "$D"/*.txt > "$D/all"; grep -c "^ok" "$D/all" | sed 's/$/ checks passed/'; [ -n "$V" ] && grep "^ok" "$D/all"; grep "load" "$D/all" | sort -t= -k2 -n | tail -3; grep -E "FAIL|EXIT|Error" "$D/all" || echo "no failures"
