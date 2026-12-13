"""Embed existing static assets losslessly into a dependency-free Worker."""
from pathlib import Path
import base64,gzip,json,mimetypes
root=Path(__file__).resolve().parent.parent
assets={}
for p in sorted((root/'dist').rglob('*')):
    if not p.is_file() or 'server' in p.relative_to(root/'dist').parts: continue
    kind=mimetypes.guess_type(p.name)[0] or 'application/octet-stream'
    if p.suffix=='.js': kind='text/javascript'
    if kind.startswith('text/') or kind=='application/json':kind+='; charset=utf-8'
    assets['/'+p.relative_to(root/'dist').as_posix()]={'type':kind,'data':base64.b64encode(gzip.compress(p.read_bytes(),mtime=0)).decode()}
out=root/'dist/server/index.js'
out.parent.mkdir(exist_ok=True)
out.write_text('const ASSET_DATA = '+json.dumps(assets,separators=(',',':'))+';\n'+(root/'backend/worker.js').read_text())
print(json.dumps({'assets':len(assets),'worker_bytes':out.stat().st_size,'gzip_bytes':len(gzip.compress(out.read_bytes()))}))
