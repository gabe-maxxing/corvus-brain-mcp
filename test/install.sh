#!/usr/bin/env bash
# With a tarball argument this also runs on an empty runner without any checkout.
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
if [[ $# == 0 ]]; then
  npm pack --pack-destination "$scratch" >/dev/null
  packages=("$scratch"/*.tgz)
  package=${packages[0]}
else
  package=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
fi
cd "$scratch"
mkdir client
cd client
export npm_config_cache="$scratch/cache" npm_config_userconfig="$scratch/npmrc"
# Exercise the exact npx launch form with only Node, npm and the release tarball.
# Keep stdin open until the server replies and require a real MCP initialization.
node --input-type=module - "$package" <<'JS'
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
const child=spawn('npx',['--yes','--package=file:'+process.argv[2],'corvus-brain-mcp'],{stdio:['pipe','pipe','inherit']});
const timeout=setTimeout(()=>child.kill(),90_000);
const send=msg=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n');
try {
  send({id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'clean-install',version:'1'}}});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const read=async()=>JSON.parse((await lines.next()).value);
  const hello=await read();
  assert.equal(hello.result.serverInfo.name,'corvus-brain-mcp');
  send({method:'notifications/initialized'});
  send({id:2,method:'tools/list',params:{}});
  assert.deepEqual((await read()).result.tools.map(t=>t.name).sort(),['about','brain_dump','join_waitlist']);
  send({id:3,method:'tools/call',params:{name:'about',arguments:{}}});
  assert.match((await read()).result.structuredContent.message,/hello@corvus.gent/);
  console.log('Clean npx install, initialization, tool list and about passed.');
} finally {
  clearTimeout(timeout);
  child.stdin.end();
}
JS
