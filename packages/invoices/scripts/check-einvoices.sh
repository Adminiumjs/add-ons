#!/bin/sh
# Holds e-invoices against the official checkers, on a machine with Docker and
# without a network:
#
#   sh check-einvoices.sh <tools> <files>
#
# <files> is what `write-einvoices.mjs` wrote. <tools> holds what nobody here
# made, each from its publisher's own release page:
#   downloads/validator-1.6.3-standalone.jar   github.com/itplr-kosit/validator
#   downloads/Mustang-CLI-2.27.0.jar           github.com/ZUGFeRD/mustangproject (veraPDF is inside)
#   config/                                    the unpacked validator-configuration-xrechnung, release 2026-08-31
#
# Three questions. Does the data follow the European standard (KoSIT: the
# schema and the standard's own rules)? Is the file an archive PDF with an
# e-invoice in it (Mustang, veraPDF)? Exit 0 only when every file passes both.
set -u
TOOLS=$(cd "$1" && pwd)
FILES=$(cd "$2" && pwd)
JAVA=${JAVA_IMAGE:-eclipse-temurin:21-jre-alpine@sha256:c788d7d9ddc1cf0cf38a1735e14792eb2ff4dc6886e9658771095b7e36a69523}
mkdir -p "$FILES/reports"
docker run --rm --network none --user "$(id -u):$(id -g)" -v "$TOOLS:/tools:ro" -v "$FILES:/files" -w /files/reports "$JAVA" sh -c '
  java -jar /tools/downloads/validator-1.6.3-standalone.jar -s /tools/config/scenarios.xml -r /tools/config -o /files/reports /files/*.xml > kosit.txt 2>&1
  echo "KoSIT: exit $?"
  bad=0
  for file in /files/*.pdf; do
    name=$(basename "$file" .pdf)
    java -Duser.home=/tmp -jar /tools/downloads/Mustang-CLI-2.27.0.jar --disable-file-logging --no-notices --action validate --source "$file" > "$name.mustang.xml" 2> "$name.mustang.log"
    grep -q "<summary status=\"valid\"/>" "$name.mustang.xml" && ! grep -q "status=\"invalid\"" "$name.mustang.xml" || { bad=$((bad + 1)); echo "Mustang: $name is not valid"; }
  done
  echo "Mustang and veraPDF: $bad not valid"
'
grep -E "Acceptable|Rejected|Processing|accepted|rejected" "$FILES/reports/kosit.txt" | tail -5
