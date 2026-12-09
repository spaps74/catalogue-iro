import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
function generate(products,home,product,paths,dates){
 const base="https://www.upstyle-destock.fr",mode="Mode, Soins de la personne, Cosmétique";
 const clean=v=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"");
 const esc=v=>clean(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const slug=v=>clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const hash=v=>{let h=14695981039346656037n;for(let i=0;i<v.length;i++)h=BigInt.asUintN(64,(h^BigInt(v.charCodeAt(i)))*1099511628211n);return h.toString(16).padStart(16,"0")};
 const key=v=>/^[a-zA-Z0-9_-]{1,240}$/.test(v)?v:"share-"+v.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,80)+"-"+hash(v);
 const title=p=>[p.marque&&p.marque!=="Autres"&&!clean(p.nom).toLowerCase().includes(clean(p.marque).toLowerCase())?p.marque:"",p.nom,p.variantSize&&p.variantSize!=="Unique"?"Taille "+p.variantSize:""].filter(Boolean).join(" — ");
 const schemaName=value=>{
  const name=clean(value).replace(/\s+/g," ").trim();
  if(name.length<=150)return name;
  return name.slice(0,150).replace(/\s+\S*$/u,"").trim()||name.slice(0,150).replace(/[\uD800-\uDBFF]$/u,"");
 };
 const brand=p=>{
  const known=value=>{const name=clean(value).trim();return ["","autre","autres","sans-marque","non-renseignee","generique"].includes(slug(name))?"":name};
  const stated=clean(p.description).match(/^\s*(?:[-•]\s*)?Marque\s*:\s*([^\r\n]+)$/im);
  return known(p.marque)||known(stated?.[1]);
 };
 // The amount shown is for this item ordered on its own.
 const shippingDetails=price=>({
  "@type":"OfferShippingDetails",
  shippingDestination:{"@type":"DefinedRegion",addressCountry:"FR"},
  shippingRate:{"@type":"MonetaryAmount",value:price>=50?0:4,currency:"EUR"},
  deliveryTime:{
   "@type":"ShippingDeliveryTime",
   handlingTime:{"@type":"QuantitativeValue",minValue:0,maxValue:2,unitCode:"DAY"},
   transitTime:{"@type":"QuantitativeValue",minValue:3,maxValue:5,unitCode:"DAY"}
  }
 });
 const returnPolicy={
  "@type":"MerchantReturnPolicy",
  applicableCountry:"FR",
  returnPolicyCategory:"https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays:14,
  returnMethod:"https://schema.org/ReturnByMail",
  returnFees:"https://schema.org/ReturnFeesCustomerResponsibility"
 };
 const available=p=>p.statut==="Disponible"&&Number(p.stock)>0;
 const condition=p=>/^neuf\b/i.test(p.etatProduit||"")?"new":/^(retour amazon|seconde main)/i.test(p.etatProduit||"")?"used":"";
 const imageList=p=>(Array.isArray(p.photos)?p.photos:[]).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()).filter(x=>/^https:\/\//i.test(x)||paths.has(x.replace(/^\/+/,""))).map(x=>/^https:\/\//i.test(x)?x:base+"/"+x.replace(/^\/+/,"").split("/").map(encodeURIComponent).join("/"));
 const gtin=p=>{let v=clean(p.gtin).trim();if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v)||/^0+$/.test(v))return "";let sum=0;for(let i=v.length-2,j=0;i>=0;i--,j++)sum+=Number(v[i])*(j%2?1:3);return (10-sum%10)%10===Number(v.at(-1))?v:""};
 const data=products.filter(p=>p.masqueDuCatalogue!==true&&typeof p.id==="string"&&p.id&&p.nom);if(new Set(data.map(p=>p.id)).size!==data.length)throw Error("Duplicate product IDs");
 const files={},urls=new Map(),groups=new Map(),items=[],excluded={sold:0,lost:0,missing:0};const addURL=(path,date)=>urls.set(base+path,date||"");
 const realDate=v=>/^\d{4}-\d{2}-\d{2}/.test(v||"")&&Number.isFinite(Date.parse(v))?v.slice(0,10):"";
 const latest=(...vs)=>vs.map(realDate).filter(Boolean).sort().at(-1)||"";
 const catalogDate=realDate(dates.catalog),templateDate=realDate(dates.template),productDate=realDate(dates.product);
 addURL("/",latest(catalogDate,templateDate));
 const put=(c,g,s,p)=>{const path="/categories/"+[c,g,s].filter(Boolean).map(slug).join("/")+"/";if(!groups.has(path))groups.set(path,{c,g,s,ps:[]});groups.get(path).ps.push(p)};
 for(const p of data){const c=clean(p.categorie),s=clean(p.sousCategorie||p.sous_categorie).trim();if(c){put(c,"","",p);let beauty=c===mode&&(/^soins?-de-la-personne$/.test(slug(s))?"Soins de la personne":/^cosmetiques?$/.test(slug(s))?"Cosmétiques":"");if(s&&!beauty)put(c,"",s,p);if(c===mode){if(beauty)put(c,beauty,"",p);else{let pg=slug(p.genre);for(const [g,match] of [["Femmes",["femme","femmes","mixte","unisexe","unisex"]],["Hommes",["homme","hommes","mixte","unisexe","unisex"]],["Enfants",["enfant","enfants"]],["Mixte",["mixte","unisexe","unisex"]]])if(match.includes(pg)){put(c,g,"",p);if(s)put(c,g,s,p)}}}}}
 const meta=(html,t,d,u,extra="")=>{let out=html.replace(/<title>[\s\S]*?<\/title>/i,`<title>${esc(t)} | Upstyle Destock</title>`).replace(/<meta name="description"[^>]*>/i,"").replace(/<link rel="canonical"[^>]*>/i,"");return out.replace(/<\/head>/i,`<meta name="description" content="${esc(d)}"><link rel="canonical" href="${esc(u)}">${extra}</head>`)};
 for(const p of data){
  let path="/p/"+key(p.id)+"/",u=base+path,t=title(p),description=clean(p.description||p.nom),d=description.replace(/\s+/g," ").slice(0,155),images=imageList(p),price=Number(p.prixVente),cond=condition(p),id=gtin(p);
  const validPrice=Number.isFinite(price)&&price>0;
  const productBrand=brand(p);
  let schema={"@context":"https://schema.org","@type":"Product",name:schemaName(t),description,image:images,...(productBrand?{brand:{"@type":"Brand",name:productBrand}}:{}),...(id?{gtin:id}:{}),...(p.sku?{sku:p.sku}:{}),...(validPrice?{offers:{"@type":"Offer",url:u,price:price.toFixed(2),priceCurrency:"EUR",shippingDetails:shippingDetails(price),hasMerchantReturnPolicy:returnPolicy,availability:"https://schema.org/"+(available(p)?"InStock":"OutOfStock"),...(cond?{itemCondition:"https://schema.org/"+(cond==="new"?"NewCondition":"UsedCondition")}:{})}}:{})};
  const json=JSON.stringify(schema).replace(/</g,"\\u003c");
  let extra=`<meta property="og:type" content="product"><meta property="og:site_name" content="Upstyle Destock"><meta property="og:url" content="${esc(u)}"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}">${images[0]?`<meta property="og:image" content="${esc(images[0])}"><meta name="twitter:card" content="summary_large_image">`:""}<script type="application/ld+json">${json}</script>`;
  let page=meta(product,t,d,u,extra).replace("<head>",'<head><base href="/">');
  const fallback=`<div id="app"><section class="card"><div class="gallery">${images[0]?`<img class="hero-img" src="${esc(images[0])}" alt="${esc(t)}">`:""}</div><div class="info"><h1>${esc(t)}</h1><p class="meta">${esc(p.etatProduit||"")} ${esc(p.taille||"")}</p><div class="desc">${esc(description)}</div><div class="pricebox"><span class="sale">${validPrice?price.toFixed(2).replace(".",",")+" €":""}</span>${Number(p.prixRetail)>price&&validPrice?`<span class="retail">${Number(p.prixRetail).toFixed(2).replace(".",",")} €</span><span class="discount">-${Math.round(100*(1-price/Number(p.prixRetail)))}%</span>`:""}</div><p>${available(p)?"Disponible":"Indisponible"}</p><a href="/produit.html?id=${encodeURIComponent(p.id)}">Voir le produit</a></div></section></div>`;
  const marker='<div id="app" class="status">Chargement du produit…</div>';
  if(!page.includes(marker)||!page.includes("const id=new URLSearchParams(location.search).get('id')||'';"))throw Error("Product template changed");
  page=page.replace(marker,()=>fallback).replace("const id=new URLSearchParams(location.search).get('id')||'';",()=>`const id=${JSON.stringify(p.id).replace(/</g,"\\u003c")};`);
  files[path.slice(1)+"index.html"]=page;
  if(available(p))addURL(path,latest(p.updatedAt||p.createdAt,productDate)||catalogDate);
  if(!available(p)){excluded.sold++;continue}if(slug(p.categorie)==="colis-perdus"){excluded.lost++;continue}if(!images.length||!validPrice||!cond||!description.trim()){excluded.missing++;continue}
  const tag=(n,v)=>`<g:${n}>${esc(v)}</g:${n}>`;
  const item=[tag("id",p.id.length<=50?p.id:"us-"+hash(p.id)),tag("title",schemaName(t)),tag("description",description.slice(0,5000)),tag("link",u),tag("image_link",images[0]),...images.slice(1,11).map(x=>tag("additional_image_link",x)),tag("availability","in_stock"),tag("price",price.toFixed(2)+" EUR"),tag("condition",cond),...(productBrand?[tag("brand",productBrand)]:[]),...(id?[tag("gtin",id)]:[]),...(p.taille&&slug(p.taille)!=="unique"?[tag("size",p.taille)]:[]),tag("product_type",[p.categorie,p.sousCategorie].filter(Boolean).join(" > ")),...(p.variantGroupId&&data.filter(x=>x.variantGroupId===p.variantGroupId).length>1&&p.variantSize?[tag("item_group_id","usg-"+hash(p.variantGroupId))]:[])];items.push("<item>"+item.join("")+"</item>");
 }
 for(const [path,v] of groups){let t=[v.c,v.g,v.s].filter(Boolean).join(" — "),live=v.ps.filter(available),ps=live.length?live:v.ps;if(live.length)addURL(path,latest(catalogDate,templateDate,...v.ps.map(p=>p.updatedAt||p.createdAt)));let children=[...groups].filter(([k])=>k.startsWith(path)&&k!==path&&k.slice(path.length).split("/").length===2);let links=children.length?`<nav class="category-seo-nav" aria-label="Sous-catégories">${children.map(([k,x])=>`<a href="${esc(k)}">${esc(x.s||x.g)}</a>`).join(" · ")}</nav>`:"";let cards=ps.map(p=>`<article class="card category-static-card"><a href="/p/${key(p.id)}/">${imageList(p)[0]?`<img loading="lazy" src="${esc(imageList(p)[0])}" alt="${esc(p.nom)}">`:""}<strong>${esc(p.nom)}</strong></a><span>${Number(p.prixVente).toFixed(2).replace(".",",")} €</span></article>`).join("");let page=meta(home,t,t+" : découvrez nos produits à prix déstockage chez Upstyle.",base+path).replace("<body>","<body class=\"category-focus\">").replace(/(<h2 id="catalogTitle">)[\s\S]*?(<\/h2>)/,(_,a,z)=>a+esc(t)+z).replace('<div class="grid" id="grid"></div>',()=>links+'<div class="grid" id="grid">'+cards+'</div>');files[path.slice(1)+"index.html"]=page}
 files["sitemap.xml"]='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...urls].map(([u,d])=>`<url><loc>${esc(u)}</loc>${d?`<lastmod>${d}</lastmod>`:""}</url>`).join("\n")+"\n</urlset>\n";
 files["merchant.xml"]='<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Upstyle Destock</title><link>'+base+'/</link><description>Catalogue Upstyle Destock France</description>\n'+items.join("\n")+'\n</channel></rss>\n';
 return {files,stats:{products:data.length,categories:groups.size,sitemap:urls.size,merchant:items.length,excluded}};
}
const root=process.cwd(),target=path.resolve(process.argv[2]||'_site');
if(target===root||!target.startsWith(root+path.sep))throw Error('Use a build subdirectory');
const paths=new Set(execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean));
function date(...files){return execFileSync('git',['log','-1','--format=%cI','--',...files],{encoding:'utf8'}).trim()}
const result=generate(JSON.parse(fs.readFileSync('produits.json','utf8')),fs.readFileSync('index.html','utf8'),fs.readFileSync('produit.html','utf8'),paths,{catalog:date('produits.json'),template:date('index.html','assets/catalogue.js','assets/catalogue.css'),product:date('produit.html','scripts/generate-seo.mjs')});
for(const [name,content] of Object.entries(result.files)){const dest=path.resolve(target,name);if(!dest.startsWith(target+path.sep))throw Error('Invalid output path');fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content)}
console.log(JSON.stringify(result.stats,null,2));
