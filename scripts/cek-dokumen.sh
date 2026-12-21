#!/usr/bin/env bash
# Screna: cek apakah docs/ dan kb/ sama dengan repo saudara, dan apakah repo tertinggal dari remote.
# Pakai: bash scripts/cek-dokumen.sh   (Windows: jalankan di Git Bash)
# Bila repo saudara tidak bersebelahan: SCRENA_SIBLING=/jalur/ke/repo-lain bash scripts/cek-dokumen.sh
set -u
here="$(cd "$(dirname "$0")/.." && pwd)"
name="$(basename "$here")"
case "$name" in
  *mobile*) other="screna-pwa" ;;
  *pwa*)    other="screna-mobile-app" ;;
  *)        other="" ;;
esac
sib="${SCRENA_SIBLING:-$(dirname "$here")/$other}"
ver() { grep -m1 -oE 'Versi dokumen: [0-9.-]+' "$1/docs/PERUBAHAN.md" 2>/dev/null | sed 's/Versi dokumen: //'; }
status=0

behind() {
  if git -C "$1" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git -C "$1" fetch -q 2>/dev/null
    n=$(git -C "$1" rev-list --count HEAD..@{u} 2>/dev/null || echo 0)
    if [ "${n:-0}" != "0" ]; then echo "  ! $(basename "$1") tertinggal $n commit dari remote. Jalankan git pull."; status=1; fi
  fi
}

echo "Repo ini    : $name  (versi dokumen: $(ver "$here"))"
behind "$here"
if [ -z "$other" ] || [ ! -d "$sib/docs" ]; then
  echo "  ! Repo saudara tidak ditemukan di: $sib"
  echo "    Clone screna-mobile-app dan screna-pwa bersebelahan, atau set SCRENA_SIBLING."
  exit 2
fi
echo "Repo saudara: $(basename "$sib")  (versi dokumen: $(ver "$sib"))"
behind "$sib"

if diff -rq --strip-trailing-cr -x '.DS_Store' -x '~$*' "$here/docs" "$sib/docs" >/dev/null 2>&1; then
  echo "  OK docs/ identik"
else
  echo "  ! docs/ BERBEDA:"; diff -rq --strip-trailing-cr -x '.DS_Store' -x '~$*' "$here/docs" "$sib/docs" | sed 's/^/    /'
  echo "    Samakan: salin docs/ dari repo yang versi dokumennya lebih baru."; status=1
fi
for f in knowledge_base.json version.json regression_cases.json; do
  if [ -f "$here/kb/$f" ] && [ -f "$sib/kb/$f" ]; then
    if diff -q --strip-trailing-cr "$here/kb/$f" "$sib/kb/$f" >/dev/null; then echo "  OK kb/$f identik"
    else echo "  ! kb/$f BERBEDA antar repo"; status=1; fi
  fi
done
[ $status -eq 0 ] && echo "Semua sinkron." || echo "Ada yang belum sinkron. Lihat AGENTS.md bagian 5."
exit $status
