const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'../prototype');const db={Phieu:{},Anh:{},reports:[]};
const API={ping:()=> 'pong',
 bootstrap:()=>({customers:[{code:'HDM',name:'HDM Home',sales:'Ms. Joy'},{code:'ZAF',name:'ZAF',sales:'Ms. Selina'}],
   suppliers:[{code:'NCC01',name:'Xưởng mây Ninh Bình',addr:'Ninh Bình'}],
   defects:[{code:'L01',name:'Mốc',en:'Mold',cls:'Cr',group:'Vật liệu'},{code:'L03',name:'Đan lỏng, hở nan',en:'',cls:'Ma',group:'Đan'},{code:'L04',name:'Lệch màu',en:'Color variation',cls:'Mi',group:'Màu'}],
   users:[{email:'hong@x',name:'Mr. Hong'},{email:'linh@x',name:'Mr. Linh'}]}),
 saveInspection:({insp})=>{db.Phieu[insp.id]=insp;return{folder:'https://drive/f/'+insp.id}},
 uploadPhoto:({photo,b64})=>{db.Anh[photo.id]={...photo,size:b64.length};return{fileId:photo.id,url:'https://drive/'+photo.id}},
 deletePhoto:({id})=>{delete db.Anh[id];return true},
 translate:({texts})=>texts.map(t=>'[EN] '+t),
 uploadReport:({filename,b64})=>{db.reports.push({filename,size:b64.length});return{url:'https://drive/r/'+filename}},
};
http.createServer((q,s)=>{
 if(q.url==='/api'&&q.method==='POST'){let b='';q.on('data',c=>b+=c);q.on('end',()=>{const r=JSON.parse(b);let out;
   try{out=r.key!=='K1'?{ok:false,error:'Sai mã bảo mật'}:{ok:true,data:API[r.action](r.data||{})}}catch(e){out={ok:false,error:e.message}}
   s.writeHead(200,{'content-type':'application/json'});s.end(JSON.stringify(out))});return}
 if(q.url==='/db'){s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify({phieu:Object.values(db.Phieu).map(p=>({id:p.id,items:p.items.length,result:p.result,tr:p.tr})),anh:Object.keys(db.Anh).length,reports:db.reports}))}
 let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}const ext=path.extname(f);s.writeHead(200,{'content-type':{'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.ttf':'font/ttf'}[ext]||'application/octet-stream'});s.end(d)});
}).listen(8787,()=>console.log('up'));
