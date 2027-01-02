import subprocess,tempfile,os,json,urllib.request,time,hashlib,sys
d=tempfile.mkdtemp();open(d+'/config.json','w').write(json.dumps({'admin':hashlib.sha256(b'boss').hexdigest(),'domain':'x.sslip.io'}))
p=subprocess.Popen([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','cloud','server.py')],env={**os.environ,'NERDIUM_DATA':d,'PORT':'8799'});time.sleep(1)
def c(m,u,b=None,t=None,**h):
    r=urllib.request.Request('http://127.0.0.1:8799'+u,method=m,data=json.dumps(b).encode() if b is not None else None,headers={**({'Authorization':'Bearer '+t} if t else {}),**{k.replace('_','-'):v for k,v in h.items()}})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r) as x: return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read())
A='A'*43+'=';B='B'*43+'=';S='c2FsdHNhbHRzYWx0c2FsdA==';ok=[]
def is_(n,x): ok.append(x); print('ok ' if x else 'NOT SO',n)
is_('hello',c('GET','/v1/hello')[1]['google'] is False)
s,r=c('POST','/v1/signup',{'user':'sam.1','auth':A,'salt':S,'device':'PC'});t=r.get('token');is_('signup',s==200 and t)
is_('name taken',c('POST','/v1/signup',{'user':'sam.1','auth':A,'salt':S})[0]==422)
is_('salt known and unknown look alike',c('POST','/v1/salt',{'user':'sam.1'})[1]['salt']==S and len(c('POST','/v1/salt',{'user':'nobody'})[1]['salt'])==24 and c('POST','/v1/salt',{'user':'nobody'})==c('POST','/v1/salt',{'user':'nobody'}))
is_('wrong password',c('POST','/v1/login',{'user':'sam.1','auth':B})[0]==403); is_('nobody',c('POST','/v1/login',{'user':'nobody','auth':B})[0]==403)
t2=c('POST','/v1/login',{'user':'sam.1','auth':A,'device':'Laptop'})[1]['token']
is_('put',c('PUT','/v1/data',{'rev':0,'box':'QUJD'},t)==(200,{'rev':1})); is_('conflict',c('PUT','/v1/data',{'rev':0,'box':'REVG'},t2)==(409,{'rev':1})); is_('get',c('GET','/v1/data',t=t2)[1]=={'rev':1,'box':'QUJD'})
is_('no token',c('GET','/v1/data')[0]==401); dv=c('GET','/v1/devices',t=t)[1]['devices'];is_('devices',len(dv)==2)
c('DELETE','/v1/devices/'+[x['id'] for x in dv if not x['here']][0],t=t);is_('signed out elsewhere',c('GET','/v1/me',t=t2)[0]==401)
is_('admin no',c('GET','/v1/manage')[0]==403 and c('GET','/v1/manage',X_Admin='no')[0]==403); m=c('GET','/v1/manage',X_Admin='boss')[1];is_('admin',m.get('people')==1)
is_('bad domain',c('POST','/v1/manage',{'domain':'x.com; rm -rf /'},X_Admin='boss')[0]==400); is_('good domain',c('POST','/v1/manage',{'domain':'nerdium.app','open':False},X_Admin='boss')[0]==200 and open(d+'/please').read()=='domain')
is_('closed',c('POST','/v1/signup',{'user':'eve','auth':A,'salt':S})[0]==403); is_('google off',c('POST','/v1/link',{})[0]==404)
raw=open(d+'/cloud.db','rb').read()+(open(d+'/cloud.db-wal','rb').read() if os.path.exists(d+'/cloud.db-wal') else b'');is_('no token or proof kept as it came',t.encode() not in raw and A.encode() not in raw)
c('POST','/v1/manage',{'google_id':'123-abc.apps.googleusercontent.com','google_secret':'GOCSPX-x'},X_Admin='boss');l=c('POST','/v1/link',{'device':'PC'})[1];is_('link',l['url'].endswith(l['code'])); is_('not yet',c('POST','/v1/link/poll',{'secret':l['secret']})==(200,{})); is_('secret not shown',  'GOCSPX' not in json.dumps(c('GET','/v1/manage',X_Admin='boss')))
is_('gone',c('DELETE','/v1/account',t=t)[0]==200 and c('GET','/v1/me',t=t)[0]==401); n=[c('POST','/v1/login',{'user':'z','auth':B})[0] for _ in range(25)];is_('slows down',429 in n)
p.kill();n=sum(map(bool,ok));print(f'  {n} of {len(ok)} passed');sys.exit(n!=len(ok))
