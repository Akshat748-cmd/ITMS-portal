"""Persistent local prototype file storage with bounded, validated content and expiring links."""
import base64, hashlib, hmac, json, os, secrets, sqlite3, time, uuid
from pathlib import Path
from urllib.parse import quote
MAX_BYTES=8*1024*1024
TYPES={'image/png':('.png',lambda b:b.startswith(b'\x89PNG\r\n\x1a\n')),'image/jpeg':('.jpg',lambda b:b.startswith(b'\xff\xd8') and b.endswith(b'\xff\xd9')),'image/webp':('.webp',lambda b:b[:4]==b'RIFF' and b[8:12]==b'WEBP'),'application/pdf':('.pdf',lambda b:b.startswith(b'%PDF-'))}
class UploadStore:
 def __init__(self,root):self.root=Path(root)
 def _db(self):
  self.root.mkdir(parents=True,exist_ok=True)
  db=sqlite3.connect(self.root/'metadata.sqlite3');db.row_factory=sqlite3.Row
  db.execute('CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY,name TEXT,mime TEXT,size INTEGER,sha256 TEXT,role TEXT,depot TEXT,purpose TEXT,created REAL,ext TEXT)')
  return db
 def save(self,name,mime,data,role,depot,purpose):
  if mime not in TYPES:raise ValueError('Use PNG, JPEG, WebP or PDF files')
  if len(data)>((MAX_BYTES+2)//3)*4:raise ValueError('Maximum file size is 8 MB')
  try:raw=base64.b64decode(data,validate=True)
  except Exception:raise ValueError('Invalid file encoding')
  if not raw or len(raw)>MAX_BYTES:raise ValueError('File must be non-empty and at most 8 MB')
  ext,valid=TYPES[mime]
  if not valid(raw):raise ValueError('File content does not match its type')
  if purpose=='breakdown' and mime=='application/pdf':raise ValueError('Breakdown evidence must be an image')
  if purpose not in ('breakdown','grievance','maintenance','lost-found'):raise ValueError('Invalid attachment purpose')
  filename=Path(name.replace('\\','/')).name.strip()[:120]
  if not filename or any(ord(c)<32 for c in filename):raise ValueError('Invalid filename')
  id=uuid.uuid4().hex
  with self._db() as db:
   path=self.root/(id+ext)
   try:
    with path.open('xb') as file:file.write(raw)
    db.execute('INSERT INTO files VALUES (?,?,?,?,?,?,?,?,?,?)',(id,filename,mime,len(raw),hashlib.sha256(raw).hexdigest(),role,depot,purpose,time.time(),ext))
   except Exception:path.unlink(missing_ok=True);raise
  return self.get(id)
 def get(self,id):
  if len(id)!=32 or not all(c in '0123456789abcdef' for c in id):return None
  with self._db() as db:row=db.execute('SELECT * FROM files WHERE id=?',(id,)).fetchone()
  return dict(row) if row else None
 def path(self,record):return self.root/(record['id']+record['ext'])
 def _secret(self):
  self.root.mkdir(parents=True,exist_ok=True);p=self.root/'.signing-key'
  if not p.exists():
   try:
    with p.open('xb') as file:file.write(secrets.token_bytes(32))
    p.chmod(0o600)
   except FileExistsError:pass
  return p.read_bytes()
 def token(self,id,expires=None):
  expires=int(expires or time.time()+7200);sig=hmac.new(self._secret(),f'{id}:{expires}'.encode(),hashlib.sha256).hexdigest()
  return f'{expires}.{sig}'
 def verify(self,id,token):
  try:expires,sig=token.split('.',1);return int(expires)>time.time() and hmac.compare_digest(self.token(id,int(expires)),token)
  except (ValueError,TypeError):return False
 def public(self,record):
  return {k:record[k] for k in ('id','name','mime','size','sha256','purpose','depot')}|{'url':f"/api/uploads/{record['id']}/content?token={quote(self.token(record['id']))}"}
 def bind_depot(self,id,depot):
  with self._db() as db:db.execute('UPDATE files SET depot=? WHERE id=?',(depot,id))
 def allowed(self,record,role):
  return role=='operator' or role=='depot' and record['depot']=='MH-SWG' or role==record['role']=='commuter'
