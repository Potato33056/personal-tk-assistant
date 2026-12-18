param([Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{40}$')][string]$Revision)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$here = Join-Path $root 'reports\ops-1218-r29'
if ($here -ne $PSScriptRoot) { throw 'Run only from reports/ops-1218-r29 in a fresh build directory.' }
$zip = Join-Path $here 'source.zip'
$dest = Join-Path $here 'build'
if ((Test-Path -LiteralPath $zip) -or (Test-Path -LiteralPath $dest)) { throw 'Build already exists.' }
if ((git -C $root rev-parse --verify HEAD) -ne $Revision) { throw 'Expected committed sources at HEAD.' }
git -C $root archive --format=zip --output=$zip $Revision -- src operations-service tools/build.mjs tools/extension-update.ps1 tools/operations-progress.mjs tools/operations-progress.html notes/operations-read-sample.md notes/operations-inventory.xlsx notes/operations-open.md CHANGELOG.md package.json
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Content -LiteralPath (Join-Path $here 'revision.txt') -Value $Revision -Encoding Ascii
python -X utf8 -m zipfile -e $zip $dest
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node (Join-Path $dest 'tools/operations-progress.mjs') $Revision
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd ci --prefix (Join-Path $dest 'operations-service') --ignore-scripts --offline --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
python -X utf8 (Join-Path $here 'stage.py')
exit $LASTEXITCODE
