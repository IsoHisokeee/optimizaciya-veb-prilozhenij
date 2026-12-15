const fs=require('node:fs'),sharp=require('sharp'),path=require('node:path');
(async()=>{
const dir=path.join(__dirname,'images');
fs.mkdirSync(dir,{recursive:true});
const src=process.argv[2]||'C:/Windows/Web/Wallpaper/Theme1/img13.jpg';
const data=fs.readFileSync(src);
const m=await sharp(data).metadata();
let result,quality;
for(let q=90;q>=1;q--){
 const image=await sharp(data).jpeg({quality:q,mozjpeg:true}).toBuffer();
 if(image.length<=200000){result=image;quality=q;break}
}
if(!result)throw Error('Размер превышен');
fs.writeFileSync(dir+'/wide.jpg',result);
const rows=[['JPEG',m.width,m.height,data.length,result.length,quality]];
for(let [f,n] of [[path.join(dir,'blog.png'),'blog'],[path.join(dir,'portal.jpg'),'portal']]){
 let a=fs.readFileSync(f),s=await sharp(a).metadata();
 let b=await sharp(a).webp(n==='blog'?{lossless:true,effort:6}:{quality:82}).toBuffer();
 if(b.length>=a.length)b=await sharp(a).webp({quality:72}).toBuffer();
 fs.writeFileSync(dir+'/'+n+'.webp',b);
 rows.push([n,s.width,s.height,a.length,b.length,n==='blog'?'WebP':'WebP']);
}
console.log(rows);fs.writeFileSync(path.join(__dirname,'size.json'),JSON.stringify(rows,null,2))
})()
