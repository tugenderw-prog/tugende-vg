#!/bin/bash
# Lance le banc complet : 3 tailles d'ecran x 3 langues = 9 parties de
# 39 routes (+ tutoriel), 4 Chrome sans fenetre a la fois (au-dela, la carte
# graphique sature et le jeu ralentit). Resultats : tests/resultats/*.csv
cd "$(dirname "$0")/.."
PARALLELE=${PARALLELE:-3}
job(){
  set -- $1
  w=$1; h=$2; m=$3; nom=$4; l=$5; port=$6
  [ "$m" = "-" ] && m=""
  extra=""
  [ "$nom" = "ordinateur" ] && [ "$l" = "en" ] && extra="--modes=time,survival,exam,review"
  # relance jusqu'a ce que tout soit joue (reprise apres une mise en veille)
  for essai in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    node tests/run_questions.mjs --w=$w --h=$h $m --port=$port --langs=$l --tutoriel $extra \
      --device=${w}x${h} --out=tests/resultats/${nom}_${l}.csv >> tests/resultats/${nom}_${l}.sortie 2>&1 && break
    pkill -f "remote-debugging-port=$port" 2>/dev/null; sleep 5
  done
}
export -f job
port=9400
for l in rw fr en; do
  for dev in "390 844 --mobile telephone" "844 390 --mobile paysage" "1440 900 - ordinateur"; do
    port=$((port+1)); echo "$dev $l $port"
  done
done | xargs -P $PARALLELE -I{} bash -c 'job "{}"; sleep 1'
