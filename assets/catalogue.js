

// Toujours démarrer la boutique en haut après un chargement ou un rafraîchissement,
// sans lancer de reset différé susceptible d'annuler le premier clic utilisateur.
if('scrollRestoration' in history){
  history.scrollRestoration='manual';
}

function forcePageTop(){
  window.scrollTo(0,0);
}

let startupScrollResetActive=true;

function stopStartupScrollReset(){
  startupScrollResetActive=false;
}

window.addEventListener('pointerdown',stopStartupScrollReset,{once:true,passive:true});
window.addEventListener('keydown',stopStartupScrollReset,{once:true});

window.addEventListener('load',()=>{
  if(!startupScrollResetActive) return;
  forcePageTop();
  requestAnimationFrame(()=>{
    if(startupScrollResetActive) forcePageTop();
    startupScrollResetActive=false;
  });
});

window.addEventListener('pageshow',event=>{
  // Sur un retour depuis le cache navigateur, ne jamais réécrire la position
  // après que l'utilisateur a commencé à interagir avec la page.
  if(event.persisted && startupScrollResetActive){
    forcePageTop();
    startupScrollResetActive=false;
  }
});

// Bandeau supérieur : visible uniquement tout en haut.
// Une flèche flottante apparaît après environ 2 lignes de produits.
let scrollUiTicking=false;

function scrollTopButtonThreshold(){
  const grid=document.getElementById('grid');
  if(!grid) return 700;

  const cards=[...grid.querySelectorAll('.card')];
  if(!cards.length) return Math.max(600,window.innerHeight*.8);

  const rowTops=[];
  for(const card of cards){
    const top=Math.round(card.offsetTop);
    if(!rowTops.some(v=>Math.abs(v-top)<=3)){
      rowTops.push(top);
    }
    if(rowTops.length>=3) break;
  }

  const gridTop=window.scrollY + grid.getBoundingClientRect().top;

  if(rowTops.length>=3){
    return gridTop + (rowTops[2]-rowTops[0]);
  }
  if(rowTops.length>=2){
    return gridTop + (rowTops[1]-rowTops[0]);
  }

  return gridTop + 450;
}

function updateScrollUI(){
  const header=document.querySelector('header');
  const topBtn=document.getElementById('scrollTopBtn');
  const currentY=Math.max(0,window.scrollY||0);

  if(header){
    header.classList.toggle('header-hidden',currentY>20);
  }

  if(topBtn){
    topBtn.classList.toggle('show',currentY>=scrollTopButtonThreshold());
  }
}

window.addEventListener('scroll',()=>{
  if(scrollUiTicking) return;
  scrollUiTicking=true;
  requestAnimationFrame(()=>{
    updateScrollUI();
    scrollUiTicking=false;
  });
},{passive:true});

window.addEventListener('load',()=>{
  updateScrollUI();
});


const WORKER_URL='https://soft-tree-927f.stephane-0f5.workers.dev';
let products=[],category='Tous',saleTypeFilter='',saleSubcatFilter='',saleGenreFilter='',cart=JSON.parse(localStorage.getItem('upstyle_cart_v2')||'[]');
let favoriteOnly=false;
let favorites=loadFavorites();
let paypalReady=false;
let paypalShippingReady=false;
let lotDiscountReady=false;
const euro=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(n||0));
const norm=s=>String(s||'')
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,' ')
  .trim()
  .replace(/\s+/g,' ');
function loadFavorites(){
  try{
    const raw=JSON.parse(localStorage.getItem('upstyle_favorites_v1')||'[]');
    return Array.isArray(raw)?raw.map(String):[];
  }catch{
    return [];
  }
}
function saveFavorites(){
  localStorage.setItem('upstyle_favorites_v1',JSON.stringify(favorites));
  updateFavoritesHeader();
}
function isFavorite(id){
  return favorites.includes(String(id));
}
function toggleFavorite(id,event){
  if(event){
    event.preventDefault();
    event.stopPropagation();
  }
  const key=String(id);
  if(isFavorite(key)){
    favorites=favorites.filter(x=>x!==key);
  }else{
    favorites.push(key);
  }
  saveFavorites();
  render();
  updateFavoritesHeader();
}
function updateFavoritesHeader(){
  const count=document.getElementById('favoritesCount');
  const icon=document.getElementById('favoritesHeaderIcon');
  const btn=document.getElementById('favoritesHeaderBtn');
  const cartBtn=document.getElementById('favoriteCartBtn');
  if(count) count.textContent=String(favorites.length);
  if(icon) icon.textContent=favoriteOnly?'♥':'♡';
  if(btn) btn.classList.toggle('favorites-active',favoriteOnly);

  if(cartBtn){
    const availableFavorites=products.filter(p=>isFavorite(p.id)&&canAddToCart(p));
    cartBtn.classList.toggle('show',favoriteOnly);
    cartBtn.disabled=!availableFavorites.length;
    cartBtn.textContent=availableFavorites.length
      ? `🛒 Ajouter les favoris au panier (${availableFavorites.length})`
      : '🛒 Aucun favori disponible';
  }
}
function showFavorites(){
  favoriteOnly=!favoriteOnly;

  if(favoriteOnly){
    category='Tous';
    saleTypeFilter='';
    saleSubcatFilter='';
    saleGenreFilter='';

    const q=document.getElementById('q');
    const brand=document.getElementById('brand');
    const size=document.getElementById('size');
    const genre=document.getElementById('genre');
    const status=document.getElementById('status');
    if(q) q.value='';
    if(brand) brand.value='';
    if(size) size.value='';
    if(genre) genre.value='';
    if(status) status.value='';

    document.querySelectorAll('.sale-type-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('#cats .chip').forEach(b=>b.classList.remove('active'));
    const subcats=document.getElementById('saleSubcats');
    if(subcats){
      subcats.classList.remove('open');
      subcats.innerHTML='';
    }
  }

  updateFavoritesHeader();
  render();
  if(favoriteOnly){document.body.classList.remove('category-focus');syncCategoryUrl();}

  const catalogue=document.getElementById('catalogue');
  if(catalogue){
    requestAnimationFrame(()=>{
      const header=document.querySelector('header');
      const headerHeight=header ? header.getBoundingClientRect().height : 0;
      const extraGap=18;
      const y=window.scrollY + catalogue.getBoundingClientRect().top - headerHeight - extraGap;
      window.scrollTo({
        top:Math.max(0,y),
        behavior:'smooth'
      });
    });
  }
}

async function load(){
  try{
    const r=await fetch(
      WORKER_URL+'/catalog?ts='+Date.now(),
      {cache:'no-store'}
    );

    if(!r.ok){
      throw new Error('Catalogue Worker HTTP '+r.status);
    }

    products=await r.json();

  }catch(e){
    console.warn('Catalogue Worker indisponible, utilisation de produits.json en secours',e);

    const r=await fetch(
      '/produits.json?ts='+Date.now(),
      {cache:'no-store'}
    );

    if(!r.ok){
      throw new Error('produits.json HTTP '+r.status);
    }

    products=await r.json();
  }

  products=products.filter(p=>p.masqueDuCatalogue!==true);
  build();
  setupCategoryDropdowns();
  if(location.pathname.startsWith('/categories/'))restoreCategoryPath();
  updateMaxDiscountBadges();
  render();
  updateCart();
  updateFavoritesHeader();
  updateScrollUI();
}
function refreshCategoryVisibility(){
  const activeTypes=new Set(products.map(inferredSaleType).filter(Boolean));
  document.querySelectorAll('[data-sale-category]').forEach(btn=>{
    btn.style.display=activeTypes.has(btn.dataset.saleCategory)?'':'none';
  });
  if(saleTypeFilter && !activeTypes.has(saleTypeFilter)){
    saleTypeFilter=''; saleSubcatFilter=''; saleGenreFilter=''; category='Tous';
    document.querySelectorAll('.sale-type-btn').forEach(b=>b.classList.remove('active'));
    document.body.classList.remove('category-focus');
    renderSubcategoryMenu('');
  }else if(saleTypeFilter){
    renderSubcategoryMenu(saleTypeFilter);
  }
}
function build(){
  refreshCategoryVisibility();
  document.getElementById('cats').innerHTML=
    '<button class="chip active" data-cat="Tous" onclick="selectAllProducts(this)">Tout le catalogue</button>';

  const brand=document.getElementById('brand');
  brand.innerHTML=
    brand.options[0].outerHTML+
    [...new Set(products.map(x=>x.marque).filter(Boolean))]
      .sort((a,b)=>String(a).localeCompare(String(b),'fr',{sensitivity:'base'}))
      .map(v=>`<option>${escapeHtml(v)}</option>`)
      .join('');

  refreshSizeOptionsForCurrentCategory();
  updateGenreFilterVisibility();
}
function setCat(c,b){
  if(c==='Tous'){ selectAllProducts(b); return; }
  favoriteOnly=false;
  updateFavoritesHeader();
  category=c;
  document.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));
  if(b) b.classList.add('active');
  refreshSizeOptionsForCurrentCategory();
  render();
  scrollToArticlesStart();
}


function escapeHtml(s){
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function normSaleTxt(s){
  return String(s||'')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .toLowerCase()
    .trim();
}

function explicitSubcategory(p){
  return String(p.sousCategorie || p.sous_categorie || '').trim();
}

function productSizes(p){
  const raw=Array.isArray(p?.tailles) && p.tailles.length
    ? p.tailles
    : String(p?.taille||'').split(/\s*(?:,|;|\/)\s*/);
  const out=[];
  const seen=new Set();
  for(const value of raw){
    const clean=String(value||'').trim();
    const key=clean.toLowerCase();
    if(!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function productSizeLabel(p){
  return productSizes(p).join(' / ');
}

function variantGroupKey(p){
  return String(p?.variantGroupId || p?.id || '').trim();
}

function productVariants(p){
  const key=variantGroupKey(p);
  return products
    .filter(x=>variantGroupKey(x)===key)
    .sort((a,b)=>String(a.taille||'').localeCompare(String(b.taille||''),'fr',{numeric:true,sensitivity:'base'}));
}

function groupedProducts(list){
  const order=[];
  const groups=new Map();
  for(const p of (list||[])){
    const key=variantGroupKey(p);
    if(!groups.has(key)){
      groups.set(key,[]);
      order.push(key);
    }
    groups.get(key).push(p);
  }
  return order.map(key=>{
    const variants=groups.get(key)||[];
    return variants.find(canAddToCart) || variants[0];
  }).filter(Boolean);
}

function groupSizeLabels(p){
  return productVariants(p)
    .map(v=>String(v.taille||productSizeLabel(v)||'').trim())
    .filter(Boolean);
}

function availableProductVariants(p){
  return productVariants(p).filter(canAddToCart);
}

function groupAvailabilityStatus(p){
  const vars=productVariants(p);
  if(vars.some(canAddToCart)) return 'Disponible';
  if(vars.some(v=>normalizedStatus(v)==='réservé' || normalizedStatus(v)==='reserve' || normalizedStatus(v)==='reservé')) return 'Réservé';
  return 'Vendu';
}


function productDiscount(p){
  const retail=Number(p?.prixRetail||0);
  const sale=Number(p?.prixVente||0);
  if(!(retail>0) || !(sale>=0) || sale>=retail) return 0;
  return Math.round((1-sale/retail)*100);
}

function maxCatalogueDiscount(){
  return products.filter(canAddToCart).reduce((max,p)=>Math.max(max,productDiscount(p)),0);
}

function updateMaxDiscountBadges(){
  const max=maxCatalogueDiscount();
  const value=max>0 ? `-${max}%` : '';
  const hero=document.getElementById('heroMaxDiscount');
  const pill=document.getElementById('destockMaxDiscount');

  if(hero) hero.textContent=value || '-';
  if(pill) pill.textContent=max>0 ? `🏷 Destock : jusqu'à -${max}%` : '🏷 Destock';
}

function normalizeGenre(value){
  const g=normSaleTxt(value);
  if(g==='hommes' || g==='homme') return 'Hommes';
  if(g==='femmes' || g==='femme') return 'Femmes';
  if(g==='enfants' || g==='enfant') return 'Enfants';
  if(g==='mixte' || g==='unisexe' || g==='unisex') return 'Mixte';
  return '';
}

function beautySection(p){
  const sub=normSaleTxt(explicitSubcategory(p));
  if(/^soins? de la personne$/.test(sub)) return 'Soins de la personne';
  if(/^cosmetiques?$/.test(sub)) return 'Cosmétiques';
  return '';
}

function genderMatchesProduct(p,genre){
  if(!genre) return true;
  if(genre==='Soins de la personne' || genre==='Cosmétiques') return beautySection(p)===genre;
  if(beautySection(p) && inferredSaleType(p)==='Mode, Soins de la personne, Cosmétique') return false;
  const pg=normalizeGenre(p?.genre||'');

  if(genre==='Hommes') return pg==='Hommes' || pg==='Mixte';
  if(genre==='Femmes') return pg==='Femmes' || pg==='Mixte';
  if(genre==='Enfants') return pg==='Enfants';
  if(genre==='Mixte') return pg==='Mixte';
  return false;
}

function clothingSubcategoriesForGenre(genre){
  const byKey=new Map();

  products
    .filter(p => inferredSaleType(p)==='Mode, Soins de la personne, Cosmétique')
    .filter(p => genderMatchesProduct(p,genre))
    .map(p => explicitSubcategory(p))
    .filter(Boolean)
    .forEach(value=>{
      const clean=String(value).trim();
      const key=normSaleTxt(clean);
      if(!byKey.has(key)) byKey.set(key,clean);
    });

  return [...byKey.values()]
    .sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
}

function refreshSizeOptionsForCurrentCategory(){
  const size=document.getElementById('size');
  if(!size) return;

  const previous=size.value;

  let source=products;
  if(saleTypeFilter){
    source=products.filter(p=>inferredSaleType(p)===saleTypeFilter);
    if(saleTypeFilter==='Mode, Soins de la personne, Cosmétique' && saleGenreFilter){
      source=source.filter(p=>genderMatchesProduct(p,saleGenreFilter));
    }
    if(saleSubcatFilter){
      source=source.filter(p=>normSaleTxt(explicitSubcategory(p))===normSaleTxt(saleSubcatFilter));
    }
  }else if(category && category!=='Tous'){
    source=products.filter(p=>p.categorie===category);
  }

  const values=[...new Set(
    source.flatMap(p=>productSizes(p))
  )].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true,sensitivity:'base'}));

  size.innerHTML=
    '<option value="">Toutes tailles</option>'+
    values.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');

  // On conserve la taille sélectionnée uniquement si elle existe
  // encore dans la nouvelle catégorie.
  if(previous && values.includes(previous)){
    size.value=previous;
  }else{
    size.value='';
  }
}


/*
  Catégorie principale :
  - priorité ABSOLUE au champ categorie réellement enregistré dans le produit ;
  - compatibilité avec les anciens produits qui avaient "Robe", "Veste", "Baskets", etc.
*/
function inferredSaleType(p){
  const cat=normSaleTxt(p.categorie||'');
  const h=normSaleTxt(`${p.categorie||''} ${p.nom||''} ${p.marque||''}`);

  // Valeurs principales actuelles saisies dans l'admin.
  if(['mode','mode, soins de la personne, cosmetique','vetement','vetements'].includes(cat)) return 'Mode, Soins de la personne, Cosmétique';
  if(['chaussures','chaussure','baskets','basket','baskets / chaussures','baskets/chaussures','basket / chaussure','basket/chaussure'].includes(cat)) return 'Chaussures / Baskets';
  if(['high-tech','high tech','hightech','informatique','informatique / tech','informatique/tech'].includes(cat)) return 'High-Tech';
  if(['loisir','loisirs','sport','sports'].includes(cat)) return 'Loisirs';
  if([
    'maison, deco, animaux',
    'maison deco animaux',
    'maison, animaux',
    'maison, soins de la personne, animaux',
    'maison soins de la personne animaux',
    'maison, deco, cosmetiques',
    'maison deco cosmetiques',
    'maison & deco',
    'maison et deco',
    'maison deco',
    'pour la maison',
    'maison'
  ].includes(cat)) return 'Maison, Déco, Animaux';
  if(['colis perdus','colis perdu','colis'].includes(cat)) return 'Colis Perdus';

  // Compatibilité anciens produits / anciennes catégories.
  if(/^(basket|baskets|chaussure|chaussures|sneaker|sneakers|botte|bottes|bottine|bottines|sandale|sandales|mule|mules|escarpin|escarpins|ballerine|ballerines)$/.test(cat)){
    return 'Chaussures / Baskets';
  }

  if(/^(accessoire|accessoires|combi-short|combi short|pantalon|pantalons|jean|jeans|robe|robes|jupe|jupes|chemise|chemises|blouse|blouses|top|tops|t-shirt|t-shirts|pull|pulls|sweat|sweats|veste|vestes|manteau|manteaux|short|shorts|legging|leggings|cargo)$/.test(cat)){
    return 'Mode, Soins de la personne, Cosmétique';
  }

  // Dernier filet de compatibilité pour les produits historiques.
  if(/basket|chaussure|sneaker|botte|bottine|sandale|mule|escarpin|ballerine/.test(h)) return 'Chaussures / Baskets';
  if(/pantalon|jean|robe|jupe|chemise|blouse|top|t-shirt|tee|pull|sweat|veste|manteau|short|legging|cargo/.test(h)) return 'Mode, Soins de la personne, Cosmétique';
  if(/informatique|electronique|ordinateur|pc\b|laptop|clavier|souris|ecran|monitor|ssd|routeur|switch|usb|dock|webcam|nas|qnap|starlink|gamesir|ugreen|gaming/.test(h)) return 'High-Tech';
  if(/sport|fitness|running|velo|cyclisme|football|tennis|padel|musculation|gym|ski|snow|randonnee/.test(h)) return 'Loisirs';
  if(/cosmetique|beaute|soin/.test(h)) return 'Mode, Soins de la personne, Cosmétique';
  if(/maison|cuisine|salle de bain|jardin|bricolage|outil|lampe|eclairage|ventilateur|aspirateur|meuble|decoration|linge|electromenager/.test(h)) return 'Maison, Déco, Animaux';
  if(/colis perdu|colis perdus|lost parcel|lost parcels/.test(h)) return 'Colis Perdus';

  return '';
}

function subcategoriesForSaleType(type){
  const byKey=new Map();

  products
    .filter(p => inferredSaleType(p)===type)
    .map(p => explicitSubcategory(p))
    .filter(Boolean)
    .forEach(value=>{
      const clean=String(value).trim();
      const key=normSaleTxt(clean);

      if(!byKey.has(key)){
        byKey.set(key,clean);
      }
    });

  return [...byKey.values()]
    .sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
}

function saleTypeAllLabel(type){
  if(type==='Mode, Soins de la personne, Cosmétique') return 'Toute la mode, soins et cosmétique';
  if(type==='Maison, Déco, Animaux') return 'Toute la maison, déco & animaux';
  if(type==='Colis Perdus') return 'Tous les colis perdus';
  if(type==='Chaussures / Baskets') return 'Toutes les chaussures / baskets';
  if(type==='High-Tech') return 'Tout le high-tech';
  if(type==='Loisirs') return 'Tous les loisirs et sports';
  return 'Tous';
}

function renderClothingGenreMenu(){
  const target=document.getElementById('saleSubcats');
  if(!target) return;

  target.innerHTML='';
  target.classList.remove('open');

  const wrap=document.createElement('div');
  wrap.className='clothing-nav';

  const top=document.createElement('div');
  top.className='clothing-genders';

  const all=document.createElement('button');
  all.type='button';
  all.className='gender-nav-btn'+(!saleGenreFilter?' active':'');
  all.textContent='Tous';
  all.addEventListener('click',()=>{
    saleGenreFilter='';
    saleSubcatFilter='';
    renderClothingGenreMenu();
    refreshSizeOptionsForCurrentCategory();
    render();
    syncCategoryUrl();
    scrollToArticlesStart();
  });
  top.appendChild(all);

  for(const genre of ['Femmes','Hommes','Enfants','Mixte','Soins de la personne','Cosmétiques']){
    if(!products.some(p=>inferredSaleType(p)==='Mode, Soins de la personne, Cosmétique' && genderMatchesProduct(p,genre))) continue;
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='gender-nav-btn'+(saleGenreFilter===genre?' active':'');
    btn.textContent=genre;
    btn.addEventListener('click',()=>{
      saleGenreFilter=genre;
      saleSubcatFilter='';
      if(genre==='Soins de la personne' || genre==='Cosmétiques'){
        const gender=document.getElementById('genre');
        if(gender) gender.value='';
        const size=document.getElementById('size');
        if(size) size.value='';
      }
      renderClothingGenreMenu();
      refreshSizeOptionsForCurrentCategory();
      render();
      syncCategoryUrl();
      scrollToArticlesStart();
    });
    top.appendChild(btn);
  }

  wrap.appendChild(top);

  {
    const isBeautySection=['Soins de la personne','Cosmétiques'].includes(saleGenreFilter);
    const subs=isBeautySection ? [] : (saleGenreFilter ? clothingSubcategoriesForGenre(saleGenreFilter) : subcategoriesForSaleType('Mode, Soins de la personne, Cosmétique')).filter(sub=>!beautySection({sousCategorie:sub}));

    if(subs.length){
      const subWrap=document.createElement('div');
      subWrap.className='clothing-subcats';

      const allSub=document.createElement('button');
      allSub.type='button';
      allSub.className='subcat-btn'+(!saleSubcatFilter?' active':'');
      allSub.textContent=saleGenreFilter ? `Tous ${saleGenreFilter.toLowerCase()}` : 'Toutes les sous-catégories';
      allSub.addEventListener('click',()=>selectSaleSubcat('',allSub));
      subWrap.appendChild(allSub);

      for(const sub of subs){
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='subcat-btn'+(normSaleTxt(saleSubcatFilter)===normSaleTxt(sub)?' active':'');
        btn.textContent=sub;
        btn.dataset.subcat=sub;
        btn.addEventListener('click',()=>selectSaleSubcat(btn.dataset.subcat,btn));
        subWrap.appendChild(btn);
      }

      wrap.appendChild(subWrap);
    }
  }

  target.appendChild(wrap);
  target.classList.add('open');
}

function renderSubcategoryMenu(type){
  const target=document.getElementById('saleSubcats');
  if(!target) return;

  target.innerHTML='';
  target.classList.remove('open');

  if(!type) return;

  if(type==='Mode, Soins de la personne, Cosmétique'){
    renderClothingGenreMenu();
    return;
  }

  // Affichage dynamique des sous-catégories sous le titre.
  // Les valeurs proviennent directement des produits publiés (sousCategorie).
  if(!['Maison, Déco, Animaux','Chaussures / Baskets','High-Tech','Loisirs'].includes(type)) return;

  const subs=subcategoriesForSaleType(type);
  if(!subs.length) return;

  const allBtn=document.createElement('button');
  allBtn.type='button';
  allBtn.className='subcat-btn'+(!saleSubcatFilter?' active':'');
  allBtn.textContent=saleTypeAllLabel(type);
  allBtn.addEventListener('click',()=>selectSaleSubcat('',allBtn));
  target.appendChild(allBtn);

  for(const sub of subs){
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='subcat-btn'+(
      normSaleTxt(saleSubcatFilter)===normSaleTxt(sub)
        ? ' active'
        : ''
    );
    btn.textContent=sub;
    btn.dataset.subcat=sub;
    btn.addEventListener('click',()=>selectSaleSubcat(btn.dataset.subcat,btn));
    target.appendChild(btn);
  }

  target.classList.add('open');
}

let categoryScrollToken=0;

function scrollToArticlesStart(){
  // Le premier clic utilisateur annule définitivement les éventuels resets
  // de position du démarrage de page.
  stopStartupScrollReset();

  const token=++categoryScrollToken;

  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      const catalogue=document.getElementById('catalogue');
      if(!catalogue || token!==categoryScrollToken) return;

      const topGap=Math.max(24,Math.min(48,window.innerHeight*0.04));
      const targetTop=Math.max(
        0,
        window.scrollY + catalogue.getBoundingClientRect().top - topGap
      );

      window.scrollTo({
        top:targetTop,
        behavior:'smooth'
      });

      // Une fois l'animation terminée, on contrôle que les changements de
      // hauteur (header/sous-catégories/images) n'ont pas déplacé la cible.
      setTimeout(()=>{
        if(token!==categoryScrollToken) return;

        const currentCatalogue=document.getElementById('catalogue');
        if(!currentCatalogue) return;

        const expectedTop=topGap;
        const actualTop=currentCatalogue.getBoundingClientRect().top;
        const drift=actualTop-expectedTop;

        // Correction uniquement si le catalogue a réellement bougé.
        // Le petit ajustement reste fluide et empêche la page de remonter.
        if(Math.abs(drift)>6){
          window.scrollTo({
            top:Math.max(0,window.scrollY+drift),
            behavior:'smooth'
          });
        }
      },650);
    });
  });
}


function updateGenreFilterVisibility(){
  const wrap=document.getElementById('genreFilterWrap');
  const genre=document.getElementById('genre');
  if(!wrap || !genre) return;

  const show =
    saleTypeFilter==='Mode, Soins de la personne, Cosmétique' ||
    saleTypeFilter==='Chaussures / Baskets';

  wrap.style.display=show ? 'inline-flex' : 'none';

  // Un genre sélectionné ne doit jamais continuer à filtrer une autre catégorie.
  if(!show){
    genre.value='';
  }
}

function categorySlug(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function currentCategoryPath(){return saleTypeFilter?'/categories/'+[saleTypeFilter,saleGenreFilter,saleSubcatFilter].filter(Boolean).map(categorySlug).join('/')+'/':'/';}
function categoryMetadata(){const parts=[saleTypeFilter==='Loisirs'?'Loisirs/Sports':saleTypeFilter,saleGenreFilter,saleSubcatFilter].filter(Boolean);document.title=parts.length?parts.join(' — ')+' | Upstyle Destock':catalogueTitle;const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.href='https://www.upstyle-destock.fr'+currentCategoryPath();}
function syncCategoryUrl(){const path=currentCategoryPath();if(location.pathname!==path||location.search||location.hash)history.pushState({upstyleCategory:true},'',path);categoryMetadata();}
function restoreCategoryPath(){
 const parts=location.pathname.split('/').filter(Boolean);if(parts[0]!=='categories'&&parts.length)return false;
 const types=[...new Set(products.map(inferredSaleType).filter(Boolean))];
 const type=parts[0]==='categories'?types.find(x=>categorySlug(x)===parts[1]):'';
 if(parts[0]==='categories'&&!type)return false;
 saleTypeFilter=type||'';saleGenreFilter='';saleSubcatFilter='';category='Tous';favoriteOnly=false;
 if(type){
  let rest=parts.slice(2);
  if(type==='Mode, Soins de la personne, Cosmétique'){
   const genre=['Femmes','Hommes','Enfants','Mixte','Soins de la personne','Cosmétiques'].find(x=>categorySlug(x)===rest[0]);
   if(genre){saleGenreFilter=genre;rest.shift();}
  }
  if(rest.length){saleSubcatFilter=subcategoriesForSaleType(type).find(x=>categorySlug(x)===rest[0])||'';}
 }
 for(const id of ['q','brand','size','genre','status']){const el=document.getElementById(id);if(el)el.value='';}
 document.querySelectorAll('.sale-type-btn').forEach(b=>b.classList.toggle('active',!!type&&b.dataset.saleCategory===type));
 const all=document.querySelector('#cats [data-cat="Tous"]');if(all)all.classList.toggle('active',!type);
 document.body.classList.toggle('category-focus',!!type);
 renderSubcategoryMenu(type||'');refreshSizeOptionsForCurrentCategory();updateGenreFilterVisibility();updateFavoritesHeader();categoryMetadata();return true;
}
function setupCategoryDropdowns(){
  const triggers=[...document.querySelectorAll('.sale-types .sale-type-btn[data-sale-category]')];
  if(!triggers.length) return;

  const themes={
    'Mode, Soins de la personne, Cosmétique':[
      ['Hauts & vestes',/pull|sweat|t-shirt|top|bustier|veste|doudoune|manteau|blouson/],
      ['Bas & tenues',/pantalon|jogging|short|robe|jupe|deguisement/],
      ['Beauté & accessoires',/soin|cosmetique|chaussette|foulard|accessoire/]
    ],
    'Chaussures / Baskets':[
      ['Sport & plein air',/running|randonnee|basket/],
      ['Sandales & mules',/sandale|mule|sabot/],
      ['Ville & habillé',/bottine|escarpin|lacets|ballerine/]
    ],
    'Maison, Déco, Animaux':[
      ['Intérieur',/rangement|luminaire|decoration|cuisine/],
      ['Jardin & bricolage',/jardin|bricolage/],
      ['Animaux',/bete|anima/]
    ],
    'High-Tech':[
      ['Protection & accessoires',/coque|housse|etui|adaptateur/],
      ['Énergie & connexion',/power|led|starlink|usb|tesla/],
      ['Audio, jeu & sécurité',/casque|manette|camera/]
    ],
    'Loisirs':[
      ['Camping & plein air',/camping|chasse/],
      ['Vélo & mobilité',/velo|moto|trottinette/],
      ['Sport & équitation',/gym|equitation/]
    ]
  };
  const panel=document.createElement('div');
  panel.id='headerSubcategories';
  panel.hidden=true;
  panel.style.cssText='position:fixed;z-index:1000;box-sizing:border-box;width:min(760px,calc(100vw - 16px));overflow:auto;overscroll-behavior:contain;padding:14px;border:1px solid #e5e5e5;border-top:4px solid #ffd400;border-radius:14px;background:#fff;color:#161616;box-shadow:0 12px 30px #0003;';
  document.body.append(panel);
  let current=null;
  let closeTimer;

  function close(restoreFocus=false){
    clearTimeout(closeTimer);
    if(!current) return;
    const trigger=current;
    current=null;
    trigger.setAttribute('aria-expanded','false');
    panel.hidden=true;
    if(restoreFocus) trigger.focus({preventScroll:true});
  }
  function scheduleClose(){
    clearTimeout(closeTimer);
    closeTimer=setTimeout(()=>{if(!panel.contains(document.activeElement)) close();},180);
  }

  function open(trigger,type,subs){
    clearTimeout(closeTimer);
    if(current===trigger) return;
    close();
    current=trigger;
    trigger.setAttribute('aria-expanded','true');
    const groups=new Map();
    const images=new Map();
    for(const product of products){
      if(inferredSaleType(product)!==type || !product.photos?.[0]) continue;
      const key=normSaleTxt(explicitSubcategory(product));
      const saved=images.get(key);
      if(!saved || (!canAddToCart(saved)&&canAddToCart(product))) images.set(key,product);
    }
    function option(label,sub){
      const button=document.createElement('button');
      button.type='button';
      button.className='subcat-btn';
      button.style.cssText='display:flex;align-items:center;gap:8px;min-width:0;min-height:58px;margin:0;padding:6px;border-radius:9px;text-align:left;white-space:normal;overflow-wrap:anywhere;';
      const photo=images.get(normSaleTxt(sub))?.photos[0];
      if(photo && sub){
        const img=document.createElement('img');
        img.alt='';
        img.loading='lazy';
        img.width=44;
        img.height=44;
        img.style.cssText='flex:none;border-radius:7px;object-fit:contain;background:#f5f5f5;';
        img.src=/^(https?:)?\/\//i.test(photo)?photo:'/'+photo.replace(/^\/+/, '');
        img.addEventListener('error',()=>img.remove(),{once:true});
        button.append(img);
      }
      const title=document.createElement('span');
      title.textContent=label;
      button.append(title);
      button.addEventListener('click',()=>{close(true);selectSaleType(type,trigger,sub);});
      return button;
    }
    const defs=themes[type]||[];
    for(const sub of subs){
      const label=defs.find(([,pattern])=>pattern.test(normSaleTxt(sub)))?.[0]||'Autres sous-catégories';
      if(!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(sub);
    }
    panel.replaceChildren(option(saleTypeAllLabel(type),''));
    for(const label of [...defs.map(([label])=>label),'Autres sous-catégories']){
      if(!groups.has(label)) continue;
      const heading=document.createElement('h3');
      heading.textContent=label;
      heading.style.cssText='margin:14px 0 6px;font-size:14px;';
      const grid=document.createElement('div');
      const columns=window.matchMedia('(max-width: 520px)').matches?2:3;
      grid.style.cssText='display:grid;grid-template-columns:repeat('+columns+',minmax(0,1fr));gap:6px;';
      for(const sub of groups.get(label)) grid.append(option(sub,sub));
      panel.append(heading,grid);
    }
    const rect=trigger.getBoundingClientRect();
    const viewport=document.documentElement.clientWidth;
    panel.style.top=Math.max(8,rect.bottom+3)+'px';
    panel.style.left=Math.max(8,Math.min(rect.left,viewport-Math.min(760,viewport-16)-8))+'px';
    panel.style.maxHeight=Math.max(80,window.innerHeight-rect.bottom-12)+'px';
    panel.hidden=false;
  }

  panel.addEventListener('pointerenter',()=>clearTimeout(closeTimer));
  panel.addEventListener('pointerleave',scheduleClose);
  for(const trigger of triggers){
    const type=trigger.dataset.saleCategory;
    const subs=subcategoriesForSaleType(type);
    if(!subs.length) continue;
    trigger.removeAttribute('onclick');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls',panel.id);
    trigger.addEventListener('pointerenter',event=>{
      if(event.pointerType==='mouse') open(trigger,type,subs);
    });
    trigger.addEventListener('pointerleave',event=>{
      if(event.pointerType==='mouse') scheduleClose();
    });
    trigger.addEventListener('click',()=>{
      if(current===trigger){close();return;}
      open(trigger,type,subs);
      panel.firstElementChild.focus({preventScroll:true});
    });
    trigger.addEventListener('keydown',event=>{
      if(event.key!=='ArrowDown') return;
      event.preventDefault();
      open(trigger,type,subs);
      panel.firstElementChild.focus({preventScroll:true});
    });
  }

  for(const name of ['click','focusin']){
    document.addEventListener(name,event=>{
      if(current&&!current.contains(event.target)&&!panel.contains(event.target)) close();
    });
  }
  document.addEventListener('keydown',event=>{
    if(current&&event.key==='Escape'){event.preventDefault();close(true);}
  });
  window.addEventListener('resize',()=>close());
  window.addEventListener('scroll',()=>close(),{passive:true});
}

function selectSaleType(type,btn,sub=''){
  if(!products.some(p=>inferredSaleType(p)===type)) return;
  btn=Array.from(document.querySelectorAll('.sale-type-btn[data-sale-category]')).find(b=>b.dataset.saleCategory===type)||btn;
  favoriteOnly=false;
  updateFavoritesHeader();
  category='Tous';
  saleTypeFilter=type;
  saleSubcatFilter=sub;
  saleGenreFilter='';

  // Nettoyer les filtres issus de la catégorie précédente.
  const q=document.getElementById('q');
  const brand=document.getElementById('brand');
  const size=document.getElementById('size');
  const genre=document.getElementById('genre');
  const status=document.getElementById('status');

  if(q) q.value='';
  if(brand) brand.value='';
  if(size) size.value='';
  if(genre) genre.value='';
  if(status) status.value='';

  document.querySelectorAll('.sale-type-btn').forEach(b=>b.classList.remove('active'));
  if(btn) btn.classList.add('active');

  const allBtn=document.querySelector('#cats [data-cat="Tous"]');
  if(allBtn) allBtn.classList.remove('active');

  renderSubcategoryMenu(type);
  refreshSizeOptionsForCurrentCategory();
  updateGenreFilterVisibility();

  document.body.classList.add('category-focus');

  render();
  syncCategoryUrl();
  scrollToArticlesStart();
}


function scrollToSubcategoryResults(){
  requestAnimationFrame(()=>{
    const catalogue=document.getElementById('catalogue');
    if(!catalogue) return;

    // Positionnement plus propre : on laisse un vrai espace au-dessus du titre
    // pour éviter que les cartes paraissent tronquées/collées au haut de l'écran.
    const topGap = Math.max(24, Math.min(48, window.innerHeight * 0.04));
    const y = window.scrollY + catalogue.getBoundingClientRect().top - topGap;

    window.scrollTo({
      top: Math.max(0,y),
      behavior: 'smooth'
    });
  });
}

function selectSaleSubcat(sub,btn){
  saleSubcatFilter=sub;

  document.querySelectorAll('#saleSubcats .subcat-btn')
    .forEach(b=>b.classList.remove('active'));

  if(btn) btn.classList.add('active');
  render();
  syncCategoryUrl();
  scrollToSubcategoryResults();
}

function passesSaleFilters(p){
  const inferredType=inferredSaleType(p);

  if(saleTypeFilter && inferredType!==saleTypeFilter){
    return false;
  }

  if(
    saleTypeFilter==='Mode, Soins de la personne, Cosmétique' &&
    saleGenreFilter &&
    !genderMatchesProduct(p,saleGenreFilter)
  ) return false;

  if(
    saleSubcatFilter &&
    normSaleTxt(explicitSubcategory(p))!==normSaleTxt(saleSubcatFilter)
  ) return false;

  return true;
}

function selectAllProducts(btn){
  // "Tous" = reset COMPLET + catalogue intégral + remontée en haut.
  favoriteOnly=false;
  updateFavoritesHeader();
  category='Tous';
  saleTypeFilter='';
  saleSubcatFilter='';
  saleGenreFilter='';

  const q=document.getElementById('q');
  const brand=document.getElementById('brand');
  const size=document.getElementById('size');
  const genre=document.getElementById('genre');
  const status=document.getElementById('status');

  if(q) q.value='';
  if(brand) brand.value='';
  if(size) size.value='';
  if(genre) genre.value='';
  if(status) status.value='';

  document.querySelectorAll('.sale-type-btn')
    .forEach(b=>b.classList.remove('active'));

  const subcats=document.getElementById('saleSubcats');
  if(subcats){
    subcats.classList.remove('open');
    subcats.innerHTML='';
  }

  document.querySelectorAll('#cats .chip')
    .forEach(b=>b.classList.remove('active'));

  if(btn) btn.classList.add('active');

  refreshSizeOptionsForCurrentCategory();
  updateGenreFilterVisibility();
  document.body.classList.remove('category-focus');
  render();
  syncCategoryUrl();
  window.scrollTo({top:0,behavior:'smooth'});
}


function resetFilters(){
  const allBtn=document.querySelector('#cats [data-cat="Tous"]');
  selectAllProducts(allBtn);
}


function isFirstPageProduct(p){
  return p?.miseEnPremierePage === true ||
         p?.miseEnPremierePage === 1 ||
         String(p?.miseEnPremierePage||'').toLowerCase()==='true';
}

function prioritizeFirstPageProducts(list){
  return list
    .map((p,index)=>({p,index}))
    .sort((a,b)=>{
      const af=isFirstPageProduct(a.p) ? 1 : 0;
      const bf=isFirstPageProduct(b.p) ? 1 : 0;
      if(af!==bf) return bf-af;
      return a.index-b.index;
    })
    .map(x=>x.p);
}


function discountPercent(p){
  const retail = Number(p?.prixRetail||0);
  const sale = Number(p?.prixVente||0);
  if(!retail || !sale || sale>=retail) return 0;
  return Math.round((1 - sale/retail) * 100);
}

function isDealOfTheMoment(p){
  return discountPercent(p) > 75;
}

function sortDealsOfTheMoment(list){
  return list
    .map((p,index)=>({p,index,discount:discountPercent(p),first:isFirstPageProduct(p)?1:0}))
    .sort((a,b)=>{
      if(a.discount!==b.discount) return b.discount-a.discount;
      if(a.first!==b.first) return b.first-a.first;
      return a.index-b.index;
    })
    .map(x=>x.p);
}

function updateDealsMomentBadge(list){
  const el=document.getElementById('destockMaxDiscount');
  if(!el) return;
  const source=(list&&list.length?list:products.filter(isDealOfTheMoment));
  const max=source.reduce((m,p)=>Math.max(m,discountPercent(p)),0);
  el.textContent=max>75 ? `🏷 Deals > 75% · jusqu'à -${max}%` : '🏷 Deals > 75%';
}

function renderDeals(){
  const list=groupedProducts(
    products.filter(isDealOfTheMoment)
  ).sort((a,b)=>discountPercent(b)-discountPercent(a));

  updateDealsMomentBadge(list);

  const target=document.getElementById('dealsGrid');
  if(!target) return;

  target.innerHTML=list.length
    ? list.map(p=>card(p)).join('')
    : '<div class="empty">Aucun produit à plus de 75% de remise.</div>';
}

function showBestDeals(){
  // Les bons plans doivent toujours afficher la zone dédiée,
  // même si l'utilisateur venait d'une catégorie qui masque les deals.
  favoriteOnly=false;
  category='Tous';
  saleTypeFilter='';
  saleSubcatFilter='';
  saleGenreFilter='';

  const q=document.getElementById('q');
  const brand=document.getElementById('brand');
  const size=document.getElementById('size');
  const genre=document.getElementById('genre');
  const status=document.getElementById('status');

  if(q) q.value='';
  if(brand) brand.value='';
  if(size) size.value='';
  if(genre) genre.value='';
  if(status) status.value='';

  document.querySelectorAll('.sale-type-btn').forEach(b=>b.classList.remove('active'));

  const subcats=document.getElementById('saleSubcats');
  if(subcats){
    subcats.classList.remove('open');
    subcats.innerHTML='';
  }

  document.body.classList.remove('category-focus');
  updateFavoritesHeader();
  refreshSizeOptionsForCurrentCategory();
  updateGenreFilterVisibility();
  render();
  syncCategoryUrl();

  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      const deals=document.getElementById('deals');
      if(!deals) return;
      const topGap=Math.max(20,Math.min(42,window.innerHeight*0.035));
      const y=window.scrollY + deals.getBoundingClientRect().top - topGap;
      window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
    });
  });
}


function renderSearchResults(list,q){
  const panel=document.getElementById('searchResultsPanel');
  if(!panel) return;

  if(!q){
    panel.classList.remove('open');
    panel.innerHTML='';
    return;
  }

  const shown=(list||[]).slice(0,12);
  const label=(list||[]).length===1?'1 produit':`${(list||[]).length} produits`;

  panel.innerHTML=`
    <div class="search-result-head">
      <span>${label} trouvé${(list||[]).length>1?'s':''}</span>
      <span>${escapeHtml(document.getElementById('q').value)}</span>
    </div>
    ${shown.length ? shown.map(p=>{
      const img=(p.photos&&p.photos[0])||'';
      return `
        <button type="button" class="search-result-item" onclick="openSearchProduct('${p.id}')">
          ${img?`<img class="search-result-thumb" src="${img}" alt="">`:`<div class="search-result-thumb"></div>`}
          <span class="search-result-info">
            <span class="search-result-name">${escapeHtml(p.nom||'')}</span>
            <span class="search-result-meta">${escapeHtml(p.marque||'')} · ${escapeHtml(p.categorie||'')}</span>
          </span>
          <span class="search-result-price">${euro(p.prixVente)}</span>
        </button>`;
    }).join('') : '<div class="search-result-empty">Aucun produit trouvé.</div>'}
  `;
  panel.classList.add('open');
}

function openSearchProduct(id){
  const panel=document.getElementById('searchResultsPanel');
  if(panel) panel.classList.remove('open');
  details(id);
}

document.addEventListener('click',e=>{
  const box=document.querySelector('.header-search');
  const panel=document.getElementById('searchResultsPanel');
  if(panel && box && !box.contains(e.target)) panel.classList.remove('open');
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    const panel=document.getElementById('searchResultsPanel');
    if(panel) panel.classList.remove('open');
  }
});

function render(){
  const q = norm(document.getElementById('q').value);
  const br = document.getElementById('brand').value;
  const sz = document.getElementById('size').value;
  const ge = document.getElementById('genre').value;
  const st = document.getElementById('status').value;

  let list;

  if(q){
    // Si la saisie correspond exactement à une catégorie, on privilégie
    // cette catégorie afin d'éviter les faux positifs dans descriptions/noms.
    const categoryAliases = {
      'mode soins de la personne cosmetique': 'Mode, Soins de la personne, Cosmétique',
      'maison deco animaux': 'Maison, Déco, Animaux',
      'maison animaux': 'Maison, Déco, Animaux',
      'mode': 'Mode, Soins de la personne, Cosmétique',
      'vetements': 'Mode, Soins de la personne, Cosmétique',
      'vetement': 'Mode, Soins de la personne, Cosmétique',
      'chaussures': 'Chaussures / Baskets',
      'chaussures baskets': 'Chaussures / Baskets',
      'baskets': 'Chaussures / Baskets',
      'baskets chaussures': 'Chaussures / Baskets',
      'high tech': 'High-Tech',
      'informatique': 'High-Tech',
      'loisirs': 'Loisirs',
      'sports': 'Loisirs',
      'sport': 'Loisirs',
      'maison deco': 'Maison, Déco, Animaux',
      'maison et deco': 'Maison, Déco, Animaux',
      'pour la maison': 'Maison, Déco, Animaux',
      'maison soins de la personne animaux': 'Maison, Déco, Animaux',
      'animaux': 'Maison, Déco, Animaux',
      'soins de la personne': 'Mode, Soins de la personne, Cosmétique',
      'maison deco cosmetiques': 'Maison, Déco, Animaux',
      'cosmetiques': 'Mode, Soins de la personne, Cosmétique',
      'soins de la personne': 'Mode, Soins de la personne, Cosmétique',
      'soins personne': 'Mode, Soins de la personne, Cosmétique',
      'beaute': 'Mode, Soins de la personne, Cosmétique',
      'animaux': 'Maison, Déco, Animaux',
      'maison cosmetiques animaux': 'Maison, Déco, Animaux',
      'colis perdus': 'Colis Perdus'
    };
    const exactCategory = categoryAliases[q];

    if(exactCategory){
      list = products.filter(p => norm(p.categorie) === norm(exactCategory));
    }else{
      // Recherche GLOBALE dans tout le catalogue.
      list = products.filter(p =>
        norm([
          p.nom,
          p.marque,
          p.categorie,
          p.sousCategorie,
          p.sous_categorie,
          productSizeLabel(p),
          p.genre,
          p.description,
          p.sku
        ].join(' ')).includes(q)
      );
    }
  }else{
    list = products.filter(p =>
      passesSaleFilters(p) &&
      (category === 'Tous' || p.categorie === category || inferredSaleType(p) === category) &&
      (!br || p.marque === br) &&
      (!sz || productSizes(p).includes(sz)) &&
      (!ge ||
        p.genre === ge ||
        ((ge === 'Hommes' || ge === 'Femmes') && p.genre === 'Mixte')
      ) &&
      (!st || p.statut === st)
    );
  }

  if(favoriteOnly){
    list=list.filter(p=>isFavorite(p.id));
  }

  list = groupedProducts(list);
  list = prioritizeFirstPageProducts(list);

  renderSearchResults(list,q);

  const count=document.getElementById('catalogCount');
  if(count) count.textContent=`${list.length} produit${list.length>1?'s':''}`;

  const title=document.getElementById('catalogTitle');
  if(title){
    if(favoriteOnly){
      title.textContent='Mes favoris';
    }else if(q){
      title.textContent=`Résultats : ${document.getElementById('q').value}`;
    }else if(saleTypeFilter){
      title.textContent=[saleTypeFilter==='Loisirs'?'Loisirs/Sports':saleTypeFilter,saleGenreFilter,saleSubcatFilter].filter(Boolean).join(' — ');
    }else{
      title.textContent='Tout le catalogue';
    }
  }

  document.getElementById('grid').innerHTML =
    list.length
      ? list.map(p => card(p)).join('')
      : `<div class="empty">${favoriteOnly?'Vous n’avez encore aucun produit en favori.':'Aucun produit dans cette catégorie.'}</div>`;

  renderDeals();
}

function stateBadge(p){
  const value=String(p.etatProduit||p.etat||'').trim();
  if(!value) return '';
  return `<span class="product-state-badge">${escapeHtml(value)}</span>`;
}


function normalizedStatus(p){
  return String(p?.statut||'').trim().toLowerCase();
}
function statusClass(p){
  const s=normalizedStatus(p);
  if(s==='vendu') return 'status-sold';
  if(s==='réservé' || s==='reserve' || s==='reservé') return 'status-reserved';
  return 'status-available';
}
function canAddToCart(p){
  const s=normalizedStatus(p);
  return s==='disponible' && stockQty(p)>0;
}

function stockQty(p){return Math.max(0,Math.floor(Number(p?.stock)||0))}
function cartQty(x){return Math.max(1,Math.floor(Number(x?.quantity)||1))}
function remainingQty(p){return Math.max(0,stockQty(p)-cart.reduce((n,x)=>n+(x.id===p.id?cartQty(x):0),0))}
function qtyPicker(p,kind){
  const max=remainingQty(p);
  if(stockQty(p)<=1 || max<=0) return '';
  return `<label class="quantity-picker">Quantité <input type="number" min="1" max="${max}" step="1" value="1" aria-label="Quantité" data-quantity="${escapeHtml(kind)}"> <small>${max} disponible(s)</small></label>`;
}
function selectedQty(el){const input=el?.querySelector('[data-quantity]');return input?Number(input.value):1}
function card(p){
  const variants=productVariants(p);
  const availableVariants=variants.filter(canAddToCart);
  const sizes=groupSizeLabels(p);
  const sizeTerm=inferredSaleType(p)==='Mode, Soins de la personne, Cosmétique'?'taille':'pointure';
  const pc=discountPercent(p);
  const img=p.photos?.[0]||'';
  const groupStatus=groupAvailabilityStatus(p);
  const groupStatusClass=groupStatus==='Vendu'?'status-sold':(groupStatus==='Réservé'?'status-reserved':'status-available');
  const fav=variants.some(v=>isFavorite(v.id));

  const cartButton=availableVariants.length===1
    ? `<button class="btn add" onclick="add('${availableVariants[0].id}',1)">Ajouter au panier</button>`
    : availableVariants.length>1
      ? `<button class="btn add" onclick="details('${p.id}')">Choisir la ${sizeTerm}</button>`
      : `<button class="btn add" disabled aria-disabled="true">Indisponible</button>`;

  return `<article class="card${groupStatus==='Vendu'?' card-sold':''}">
    <div class="pic" onclick="details('${p.id}')" title="Voir le produit">
      ${img?`<img src="${img}" alt="${p.nom||''}">`:'<div class="empty">PHOTO</div>'}
      <span class="badge status ${groupStatusClass}">${groupStatus}</span>
      <span class="badge brandbadge">${p.marque||''}</span>
      <button type="button" class="favorite-btn ${fav?'active':''}" onclick="toggleGroupFavorite('${p.id}',event)" aria-label="${fav?'Retirer des favoris':'Ajouter aux favoris'}" title="${fav?'Retirer des favoris':'Ajouter aux favoris'}"><svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21S3 15.4 3 8.8C3 3.9 9 2.4 12 6.7c3-4.3 9-2.8 9 2.1C21 15.4 12 21 12 21Z"/></svg></button>
    </div>
    <div class="info">
      <div class="name">${p.nom}</div>
      <div class="meta">${p.categorie||''}${sizes.length?' · '+sizeTerm[0].toUpperCase()+sizeTerm.slice(1)+(sizes.length>1?'s':'')+' '+sizes.join(' · '):''}${p.sku?' · Réf. '+p.sku:''}</div>
      <div class="desc">${p.description||''}</div>
      <div class="prices">
        ${p.prixRetail?`<span class="retail">${euro(p.prixRetail)}</span>`:''}
        <span class="sale">${euro(p.prixVente)}</span>
        ${pc>0?`<span class="discount">-${pc}%</span>`:''}
      </div>
      <div class="card-actions">
        ${p.marque?`<span class="brand-badge">${escapeHtml(p.marque)}</span>`:''}
        <a class="btn details" style="text-decoration:none;text-align:center" href="/p/${encodeURIComponent(productShareKey(p.id))}/" onclick="if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();details('${p.id}')">Voir le détail</a>
        ${cartButton}
      </div>
    </div>
  </article>`;
}

function toggleGroupFavorite(id,event){
  if(event){
    event.preventDefault();
    event.stopPropagation();
  }
  const p=products.find(x=>x.id===id);
  if(!p) return;
  const variants=productVariants(p);
  const allFav=variants.every(v=>isFavorite(v.id));
  const ids=new Set(variants.map(v=>String(v.id)));
  favorites=favorites.filter(x=>!ids.has(String(x)));
  if(!allFav) favorites.push(...variants.map(v=>String(v.id)));
  saveFavorites();
  render();
  updateFavoritesHeader();
}

let catalogueReturnUrl=null;
const catalogueTitle='Upstyle Destock | Déstockage grandes marques, mode et high-tech';
function details(id,fromHistory=false){
  const requested=products.find(x=>x.id===id);
  if(!requested) return;

  const variants=productVariants(requested);
  const selected=variants.find(v=>v.id===id) || variants.find(canAddToCart) || variants[0];
  if(!selected) return;

  const target='/p/'+encodeURIComponent(productShareKey(selected.id))+'/';
  if(!fromHistory && location.pathname!==target){
    if(catalogueReturnUrl===null){catalogueReturnUrl=location.pathname+location.search+location.hash;history.pushState({upstyleProduct:selected.id,returnUrl:catalogueReturnUrl},'',target);}
    else history.replaceState({upstyleProduct:selected.id,returnUrl:catalogueReturnUrl},'',target);
  }
  document.title=(selected.marque?selected.marque+' — ':'')+selected.nom+' | Upstyle Destock';
  const available=canAddToCart(selected);
  const fav=variants.some(v=>isFavorite(v.id));
  const hasSizes=variants.some(v=>String(v.taille||'').trim());
  const sizeTerm=inferredSaleType(selected)==='Mode, Soins de la personne, Cosmétique'?'Taille':'Pointure';

  const sizeSelector=hasSizes && variants.length>1
    ? `<div class="variant-size-picker" style="margin:12px 0">
        <label for="detailVariantSize" style="display:block;font-weight:900;margin-bottom:6px">Choisir la ${sizeTerm.toLowerCase()}</label>
        <select id="detailVariantSize" onchange="details(this.value)" style="width:100%;max-width:240px;padding:10px;border-radius:10px;border:1px solid #ddd">
          ${variants.map(v=>{
            const label=escapeHtml(v.taille||productSizeLabel(v)||'—');
            const suffix=canAddToCart(v)?'':' — Indisponible';
            return `<option value="${escapeHtml(v.id)}" ${v.id===selected.id?'selected':''} ${canAddToCart(v)?'':'disabled'}>${label}${suffix}</option>`;
          }).join('')}
        </select>
      </div>`
    : '';

  document.getElementById('detailBody').innerHTML=`
    <div class="detail-head">
      <h2>${selected.marque? escapeHtml(selected.marque)+' — ':''}${escapeHtml(selected.nom||'')}</h2>
      <div class="detail-actions">
        <button type="button" class="detail-action favorite-btn ${fav?'active':''}" onclick="toggleGroupFavorite('${selected.id}',event)" aria-label="${fav?'Retirer des favoris':'Ajouter aux favoris'}" title="${fav?'Retirer des favoris':'Ajouter aux favoris'}"><svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21S3 15.4 3 8.8C3 3.9 9 2.4 12 6.7c3-4.3 9-2.8 9 2.1C21 15.4 12 21 12 21Z"/></svg></button>
        <button type="button" class="detail-action detail-cart-btn" ${available?`onclick="addFromDetail('${selected.id}')"`:'disabled aria-disabled="true"'} aria-label="Ajouter au panier" title="${available?'Ajouter au panier':sizeTerm+' indisponible'}">🛒</button>
        <button type="button" class="detail-action detail-question-btn" onclick="openProductQuestion('${selected.id}')" aria-label="Poser une question sur ce produit" title="Poser une question"><svg aria-hidden="true" focusable="false" width="30" height="30" viewBox="0 0 30 30"><rect x="1" y="5" width="28" height="20" rx="4" fill="currentColor"/><path d="m3 8 9.5 7.5a4 4 0 0 0 5 0L27 8" fill="none" stroke="#246fa4" stroke-width="2" stroke-linecap="round"/></svg></button>
        <button type="button" class="detail-action detail-whatsapp-btn" onclick="shareProductWhatsApp('${selected.id}')" aria-label="Partager sur WhatsApp" title="Partager sur WhatsApp"><svg aria-hidden="true" focusable="false" width="21" height="21" viewBox="0 0 16 16" fill="currentColor"><path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.93 7.93 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93a7.898 7.898 0 0 0-2.327-5.607ZM7.994 14.521a6.58 6.58 0 0 1-3.354-.918l-.24-.144-2.494.655.665-2.43-.157-.25a6.56 6.56 0 0 1-1.008-3.508c0-3.63 2.958-6.588 6.592-6.588a6.54 6.54 0 0 1 4.658 1.932 6.55 6.55 0 0 1 1.93 4.66c-.004 3.634-2.962 6.591-6.592 6.591Zm3.615-4.935c-.197-.1-1.17-.578-1.351-.645-.182-.066-.314-.1-.447.1-.132.197-.512.645-.629.778-.116.132-.231.149-.43.05-.198-.1-.836-.309-1.593-.986-.589-.526-.986-1.176-1.102-1.374-.115-.197-.012-.304.087-.403.09-.089.198-.232.298-.347.1-.115.132-.197.198-.33.066-.132.033-.248-.017-.347-.05-.1-.446-1.074-.612-1.47-.16-.388-.324-.336-.446-.341-.115-.006-.248-.007-.38-.007a.73.73 0 0 0-.53.248c-.181.198-.694.677-.694 1.653 0 .975.71 1.918.81 2.05.1.132 1.397 2.133 3.384 2.992.473.204.842.326 1.13.418.475.151.908.13 1.25.079.381-.057 1.17-.48 1.335-.943.165-.463.165-.86.116-.943-.05-.083-.182-.132-.38-.232Z"/></svg></button>
        ${available?'<button type="button" class="detail-action detail-offer-btn" id="makeOfferBtn" aria-label="Faire une offre" title="Faire une offre (raisonnable 😉)">$</button>':''}
      </div>
    </div>
    ${stateBadge(selected)}
    <div class="meta">${escapeHtml(selected.categorie||'')}${selected.taille?' · '+sizeTerm+' '+escapeHtml(selected.taille):''} <span class="detail-status ${statusClass(selected)}">${escapeHtml(selected.statut||'')}</span></div>
    ${sizeSelector}
    <div class="detail-price-row">
      ${discountPercent(selected)>0?`<span class="retail">${euro(selected.prixRetail)}</span>`:''}
      <span class="sale">${euro(selected.prixVente)}</span>
      ${discountPercent(selected)>0?`<span class="discount">-${discountPercent(selected)} %</span>`:''}
    </div>
    <div class="detailphotos">${(selected.photos||[]).map((x,i)=>`<img src="${x}" onclick="openZoomGallery('${selected.id}',${i})" title="Cliquer pour agrandir">`).join('')}</div>
    <p class="detail-description">${escapeHtml(selected.description||'Aucune description renseignée.')}</p>
    
  `;

  document.getElementById('detail').classList.add('open');
  document.getElementById('makeOfferBtn')?.addEventListener('click',async event=>{
    try{
      const {openPriceOffer}=await import('/assets/price-offer.js?v=20261204-clin-oeil');
      openPriceOffer(selected,WORKER_URL+'/product-question');
    }catch{
      alert('Le formulaire d’offre est indisponible. Réessayez dans un instant.');
    }
  });
}

function toggleDetailFavorite(id,event){
  if(event){
    event.preventDefault();
    event.stopPropagation();
  }

  const key=String(id);
  if(isFavorite(key)){
    favorites=favorites.filter(x=>x!==key);
  }else{
    favorites.push(key);
  }

  saveFavorites();
  render();
  updateFavoritesHeader();
  details(id);
}

function addFromDetail(id){
  const qty=1;
  if(add(id,qty)) closeDetail();
}

function productShareKey(value){
  const id=String(value||'');
  if(/^[a-zA-Z0-9_-]{1,240}$/.test(id)) return id;
  let h=14695981039346656037n;
  for(let i=0;i<id.length;i++) h=BigInt.asUintN(64,(h^BigInt(id.charCodeAt(i)))*1099511628211n);
  return 'share-'+id.replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,80)+'-'+h.toString(16).padStart(16,'0');
}
function shareProductWhatsApp(id){
  const p=products.find(x=>String(x.id)===String(id));
  if(!p) return;

  const shareUrl='https://www.upstyle-destock.fr/p/'+encodeURIComponent(productShareKey(p.id))+'/?v='+Date.now();
  const message='J’ai trouvé ça qui pourrait t’intéresser '+String.fromCodePoint(0x1F440)+'\n'+shareUrl;

  window.open(
    'https://wa.me/?text='+encodeURIComponent(message),
    '_blank',
    'noopener'
  );
}

function openProductQuestion(id){
  const p=products.find(x=>String(x.id)===String(id));
  if(!p) return;
  document.getElementById('questionProductId').value=String(p.id||'');
  document.getElementById('questionProductLabel').textContent=(p.marque?p.marque+' — ':'')+(p.nom||'Produit');
  if(accountUser){
    const name=[accountUser.firstName,accountUser.lastName].filter(Boolean).join(' ').trim();
    if(name) document.getElementById('questionName').value=name;
    if(accountUser.email) document.getElementById('questionEmail').value=accountUser.email;
  }
  document.getElementById('questionText').value='';
  const modal=document.getElementById('productQuestionModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
}
function closeProductQuestion(){
  const modal=document.getElementById('productQuestionModal');
  if(!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden','true');
}
async function sendProductQuestion(event){
  event.preventDefault();
  const id=document.getElementById('questionProductId').value;
  const p=products.find(x=>String(x.id)===String(id));
  if(!p) return;

  const name=document.getElementById('questionName').value.trim();
  const email=document.getElementById('questionEmail').value.trim();
  const question=document.getElementById('questionText').value.trim();
  const website=document.getElementById('questionWebsite')?.value.trim()||'';
  const btn=document.getElementById('questionSubmitBtn');
  const status=document.getElementById('questionStatus');

  if(!name||!email||!question) return;

  try{
    if(btn){btn.disabled=true;btn.textContent='Envoi…';}
    if(status){status.textContent='Envoi de votre question…';status.style.color='#666';}

    const r=await fetch(WORKER_URL+'/product-question',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        productId:String(p.id||''),
        name,
        email,
        question,
        website
      })
    });

    const data=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(data.error||('Erreur HTTP '+r.status));

    if(status){status.textContent=data.message||'Votre question a bien été envoyée.';status.style.color='#18703a';}
    document.getElementById('questionText').value='';
    setTimeout(closeProductQuestion,1400);
  }catch(e){
    if(status){status.textContent='Erreur : '+String(e.message||e);status.style.color='#a11';}
  }finally{
    if(btn){btn.disabled=false;btn.textContent='✉ Envoyer la question';}
  }
}

function closeDetail(){document.getElementById('detail').classList.remove('open');if(catalogueReturnUrl!==null){const back=catalogueReturnUrl;catalogueReturnUrl=null;if(history.state?.upstyleProduct&&history.state?.returnUrl===back){history.back();return;}history.replaceState(null,'',back);}categoryMetadata();}
window.addEventListener('popstate',()=>{const p=products.find(x=>location.pathname==='/p/'+encodeURIComponent(productShareKey(x.id))+'/');if(p){catalogueReturnUrl=history.state?.returnUrl||currentCategoryPath();details(p.id,true);}else{catalogueReturnUrl=null;document.getElementById('detail').classList.remove('open');if(restoreCategoryPath())render();}});
function addFavoritesToCart(){
  const favProducts=products.filter(p=>isFavorite(p.id)&&canAddToCart(p));
  if(!favProducts.length) return;

  let added=0;
  for(const p of favProducts){
    if(cart.some(x=>x.id===p.id)) continue;
    cart.push({
      id:p.id,
      nom:p.nom,
      marque:p.marque,
      taille:productSizeLabel(p),
      prixVente:p.prixVente,
      quantity:1
    });
    added++;
  }

  localStorage.setItem('upstyle_cart_v2',JSON.stringify(cart));
  updateCart();
  updateFavoritesHeader();
  openCart();

  if(!added){
    const status=document.getElementById('paypalStatus');
    if(status){
      status.className='paypal-status show info';
      status.textContent='Tous vos favoris disponibles sont déjà dans le panier.';
    }
  }
}

function persistCart(){localStorage.setItem('upstyle_cart_v2',JSON.stringify(cart))}
function add(id,quantity=1){
  const p=products.find(x=>x.id===id);
  if(!p||!canAddToCart(p))return false;
  const remaining=remainingQty(p);
  if(!Number.isInteger(quantity)||quantity<1||quantity>remaining){
    alert(remaining?'Quantité disponible : '+remaining:'Le stock disponible est déjà dans votre panier.');
    return false;
  }
  const row=cart.find(x=>x.id===id);
  if(row?.offerId){alert('Le prix accepté est valable pour un exemplaire.');return false;}
  if(row)row.quantity=cartQty(row)+quantity;
  else cart.push({id:p.id,nom:p.nom,marque:p.marque,taille:productSizeLabel(p),prixVente:p.prixVente,quantity});
  persistCart();updateCart();render();openCart();return true;
}
function removeItem(id){cart=cart.filter(x=>x.id!==id);persistCart();updateCart();render()}
function setCartQty(id,value){
  const row=cart.find(x=>x.id===id),p=products.find(x=>x.id===id);
  if(!row||!p)return;
  const q=Number(value);
  if(row.offerId&&q!==1){updateCart();return;}
  if(!canAddToCart(p)||!Number.isInteger(q)||q<1||q>stockQty(p)){
    alert('Quantité non disponible. Stock : '+(canAddToCart(p)?stockQty(p):0));updateCart();return;
  }
  row.quantity=q;persistCart();updateCart();render();
}
function cartSubtotalAmount(){return Math.round(cart.reduce((s,x)=>s+Number(x.prixVente||0)*cartQty(x),0)*100)/100}
function cartShippingAmount(){const netCents=Math.round(cartSubtotalAmount()*100)-Math.round(cartLotAmount()*100);return cart.length&&netCents<5000?4:0;}
function cartLotRate(){
  if(!lotDiscountReady) return 0;
  const count=cart.reduce((sum,item)=>sum+(item.offerId?0:cartQty(item)),0);
  return count>=5?15:count>=3?10:count===2?5:0;
}
function cartLotAmount(){const eligible=cart.filter(item=>!item.offerId).reduce((sum,item)=>sum+Math.round(Number(item.prixVente)*100)*cartQty(item),0);return Math.round(eligible*cartLotRate()/100)/100;}
function cartTotalAmount(){return (Math.round(cartSubtotalAmount()*100)+cartShippingAmount()*100-Math.round(cartLotAmount()*100))/100;}
function validCartStock(){return cart.every(x=>{const p=products.find(p=>p.id===x.id);return p&&canAddToCart(p)&&cartQty(x)<=stockQty(p)})}
function updateCart(){
  document.getElementById('cartCount').textContent=cart.reduce((n,x)=>n+cartQty(x),0);
  document.getElementById('cartRows').innerHTML=cart.length?cart.map(x=>{
    const p=products.find(p=>p.id===x.id),max=p&&canAddToCart(p)?stockQty(p):0,q=cartQty(x);
    return `<div class="cartrow"><div><b>${escapeHtml(x.marque||'')} ${escapeHtml(x.nom||'')}</b><div class="meta">${x.taille?'Taille '+escapeHtml(x.taille)+' · ':''}${euro(x.prixVente)} / unité</div><label class="quantity-picker">Quantité <input type="number" min="1" max="${Math.max(1,max)}" step="1" value="${q}" onchange="setCartQty('${escapeHtml(x.id)}',this.value)" ${max?'':'disabled'}></label>${q>max?'<div class="meta">Stock insuffisant — ajustez ou retirez cet article.</div>':''}<b>${euro(Number(x.prixVente||0)*q)}</b></div><button onclick="removeItem('${escapeHtml(x.id)}')">Retirer</button></div>`;
  }).join(''):'Panier vide';
  const subtotal=document.getElementById('cartSubtotal');
  subtotal.textContent=euro(cartSubtotalAmount());
  let discountRow=document.getElementById('cartLotDiscount');
  if(!discountRow){
    discountRow=document.createElement('div');
    discountRow.id='cartLotDiscount';
    discountRow.className='total';
    discountRow.innerHTML='<span></span><span></span>';
    subtotal.parentElement.after(discountRow);
  }
  const discount=cartLotAmount();
  discountRow.style.display=discount>0?'':'none';
  discountRow.firstElementChild.textContent='Remise par lot ('+cartLotRate()+' %)';
  discountRow.lastElementChild.textContent=euro(-discount);
  document.getElementById('cartShipping').textContent=cart.length?(cartShippingAmount()?euro(cartShippingAmount()):'Offerte'):'—';
  document.getElementById('cartTotal').textContent=euro(cartTotalAmount());
  const shippingNote=document.getElementById('shippingPaymentNote');
  if(shippingNote)shippingNote.hidden=!cartShippingAmount()||paypalShippingReady;
}
const MONDIAL_RELAY_KEY='upstyle_mondial_relay_point';

function getMondialRelayPoint(){
  return String(document.getElementById('mondialRelayPoint')?.value||'').trim();
}
function saveMondialRelayPoint(){
  const value=getMondialRelayPoint();
  if(value) localStorage.setItem(MONDIAL_RELAY_KEY,value);
  else localStorage.removeItem(MONDIAL_RELAY_KEY);
}
function requireMondialRelayPoint(){
  const point=getMondialRelayPoint();
  if(point) return point;

  const field=document.getElementById('mondialRelayPoint');
  if(field){
    field.focus();
    field.scrollIntoView({behavior:'smooth',block:'center'});
  }
  paypalMessage('⚠️ Choisissez d’abord votre Point Mondial Relay / Locker.','error');
  return '';
}
function openCart(){
  const saved=localStorage.getItem(MONDIAL_RELAY_KEY)||'';
  const field=document.getElementById('mondialRelayPoint');
  if(field && !field.value) field.value=saved;
  document.getElementById('cart').classList.add('open');
}
function closeCart(){document.getElementById('cart').classList.remove('open')}


document.addEventListener('keydown',event=>{if(event.key==='Escape') closeAccount();});
const ACCOUNT_TOKEN_KEY='upstyle_account_token';
let accountUser=null;

function accountToken(){return localStorage.getItem(ACCOUNT_TOKEN_KEY)||''}
function accountHeaders(extra={}){
  const token=accountToken();
  return {...extra,...(token?{'Authorization':'Bearer '+token}:{})};
}
function accountStatus(text,type='info'){
  const el=document.getElementById('accountStatus'); if(!el)return;
  el.textContent=text||''; el.className='account-status'+(text?' show '+type:'');
}
function showAccountAuthTab(tab){
  const login=tab==='login';
  document.getElementById('loginForm').style.display=login?'flex':'none';
  document.getElementById('registerForm').style.display=login?'none':'flex';
  document.getElementById('loginTabBtn').classList.toggle('active',login);
  document.getElementById('registerTabBtn').classList.toggle('active',!login);
  accountStatus('');
}
function showAccountTab(tab){
  const orders=document.getElementById('ordersTabBtn');
  let offers=document.getElementById('offersTabBtn');
  if(!offers){
    offers=orders.cloneNode(false);
    offers.id='offersTabBtn';
    offers.removeAttribute('onclick');
    offers.textContent='Mes offres';
    offers.onclick=()=>showAccountTab('offers');
    orders.after(offers);
    const pane=document.createElement('div');
    pane.id='accountOffersPane';
    document.getElementById('accountOrdersPane').after(pane);
  }
  for(const [name,button,pane] of [['profile','profileTabBtn','accountProfilePane'],['orders','ordersTabBtn','accountOrdersPane'],['offers','offersTabBtn','accountOffersPane']]){
    document.getElementById(pane).style.display=name===tab?'block':'none';
    document.getElementById(button).classList.toggle('active',name===tab);
  }
  if(tab==='orders') loadAccountOrders();
  if(tab==='offers') loadAccountOffers();
}

async function loadAccountOffers(){
  const pane=document.getElementById('accountOffersPane');
  pane.textContent='Chargement des offres…';
  try{
    const token=location.hash.startsWith('#offre=')?location.hash.slice(7):'';
    const result=await accountApi('/account/offers',token?{method:'POST',body:JSON.stringify({token})}:{});
    if(token) history.replaceState(history.state,'',location.pathname+location.search);
    if(!Array.isArray(result.offers)) throw Error('Liste indisponible.');
    pane.replaceChildren();
    if(!result.offers.length) pane.textContent='Aucune offre pour le moment.';
    for(const offer of result.offers){
      const row=document.createElement('article');
      row.style.cssText='padding:12px;border:1px solid #ddd;border-radius:10px;margin:8px 0';
      const title=document.createElement('strong');
      title.textContent=[offer.product_brand,offer.product_name].filter(Boolean).join(' — ');
      const line=document.createElement('p');
      line.style.whiteSpace='pre-wrap';
      const status=offer.paid_at?'Payée':offer.checkout_order?'Paiement en cours':({accepted:'Acceptée',counter:'Contre-offre',refused:'Refusée'}[offer.decision]||'En attente');
      line.textContent=[status,offer.question,offer.counter_cents?('Contre-offre : '+euro(offer.counter_cents/100)):'',offer.comment?('Upstyle : '+offer.comment):''].filter(Boolean).join('\n');
      row.append(title,line);
      const amount=/^Offre de prix Upstyle : (\d+\.\d{2}) EUR/.exec(offer.question||'');
      if(offer.decision==='accepted'&&!offer.checkout_order&&!offer.paid_at&&amount){
        const addOffer=document.createElement('button');
        addOffer.type='button';
        addOffer.className='account-primary';
        addOffer.textContent='Ajouter au panier à '+euro(Number(amount[1]));
        addOffer.onclick=()=>{
          const p=products.find(item=>item.id===offer.product_id);
          if(!p||!canAddToCart(p)){alert('Cet article est indisponible.');return;}
          if(cart.some(item=>item.offerId&&item.offerId!==offer.id)){alert('Une seule offre acceptée par commande.');return;}
          if(cart.some(item=>item.id===p.id&&cartQty(item)>1)){alert('Retirez les autres exemplaires de cet article avant d’utiliser l’offre.');return;}
          cart=cart.filter(item=>item.id!==p.id);
          cart.push({id:p.id,nom:p.nom,marque:p.marque,taille:productSizeLabel(p),prixVente:Number(amount[1]),quantity:1,offerId:offer.id});
          persistCart();updateCart();render();closeAccount();openCart();
        };
        row.append(addOffer);
      }
      pane.append(row);
    }
  }catch(error){pane.textContent='Impossible de charger les offres. '+error.message;}
}
function updateAccountHeader(){
  const label=document.getElementById('accountHeaderLabel');
  if(label) label.textContent=accountUser?.firstName||'Mon compte';
}
function fillAccountProfile(user){
  accountUser=user||null; if(!accountUser)return;
  document.getElementById('accountDisplayName').textContent=[accountUser.firstName,accountUser.lastName].filter(Boolean).join(' ')||'Mon compte';
  document.getElementById('accountDisplayEmail').textContent=accountUser.email||'';
  const fields={accFirstName:'firstName',accLastName:'lastName',accPhone:'phone',accAddress1:'address1',accAddress2:'address2',accPostalCode:'postalCode',accCity:'city',accCountry:'country'};
  for(const [id,key] of Object.entries(fields)){const el=document.getElementById(id);if(el)el.value=accountUser[key]||''}
  updateAccountHeader();
}
async function accountApi(path,options={}){
  const response=await fetch(WORKER_URL+path,{...options,headers:accountHeaders({...((options.body)?{'Content-Type':'application/json'}:{}),...(options.headers||{})})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data?.error||`Erreur HTTP ${response.status}`);
  return data;
}
async function refreshAccountSession(){
  if(!accountToken()){accountUser=null;updateAccountHeader();return false}
  try{const data=await accountApi('/account/me',{method:'GET'});fillAccountProfile(data.user);return true}
  catch{localStorage.removeItem(ACCOUNT_TOKEN_KEY);accountUser=null;updateAccountHeader();return false}
}
async function openAccount(){
  const modal=document.getElementById('accountModal');modal.classList.add('open');modal.setAttribute('aria-hidden','false');accountStatus('');
  const logged=await refreshAccountSession();
  document.getElementById('accountLoggedOut').style.display=logged?'none':'block';
  document.getElementById('accountLoggedIn').style.display=logged?'block':'none';
  if(logged)showAccountTab(location.hash.startsWith('#offre=')?'offers':'profile');else showAccountAuthTab('login');
}
function closeAccount(){const modal=document.getElementById('accountModal');modal.classList.remove('open');modal.setAttribute('aria-hidden','true')}
async function accountLogin(event){
  event.preventDefault();accountStatus('Connexion…','info');
  try{
    const data=await accountApi('/account/login',{method:'POST',body:JSON.stringify({email:document.getElementById('loginEmail').value,password:document.getElementById('loginPassword').value})});
    localStorage.setItem(ACCOUNT_TOKEN_KEY,data.token);fillAccountProfile(data.user);
    document.getElementById('accountLoggedOut').style.display='none';document.getElementById('accountLoggedIn').style.display='block';showAccountTab(location.hash.startsWith('#offre=')?'offers':'profile');accountStatus('Connexion réussie.','ok');
  }catch(e){accountStatus(e.message,'error')}
}
async function accountRegister(event){
  event.preventDefault();accountStatus('Création du compte…','info');
  try{
    const data=await accountApi('/account/register',{method:'POST',body:JSON.stringify({firstName:document.getElementById('registerFirstName').value,lastName:document.getElementById('registerLastName').value,email:document.getElementById('registerEmail').value,password:document.getElementById('registerPassword').value})});
    localStorage.setItem(ACCOUNT_TOKEN_KEY,data.token);fillAccountProfile(data.user);
    document.getElementById('accountLoggedOut').style.display='none';document.getElementById('accountLoggedIn').style.display='block';showAccountTab(location.hash.startsWith('#offre=')?'offers':'profile');accountStatus('Compte créé.','ok');
  }catch(e){accountStatus(e.message,'error')}
}
async function saveAccountProfile(event){
  event.preventDefault();accountStatus('Enregistrement…','info');
  try{
    const data=await accountApi('/account/profile',{method:'PUT',body:JSON.stringify({firstName:document.getElementById('accFirstName').value,lastName:document.getElementById('accLastName').value,phone:document.getElementById('accPhone').value,address1:document.getElementById('accAddress1').value,address2:document.getElementById('accAddress2').value,postalCode:document.getElementById('accPostalCode').value,city:document.getElementById('accCity').value,country:document.getElementById('accCountry').value})});
    fillAccountProfile(data.user);accountStatus('Informations enregistrées.','ok');
  }catch(e){accountStatus(e.message,'error')}
}
async function loadAccountOrders(){
  const target=document.getElementById('accountOrdersList');target.innerHTML='<div class="empty">Chargement…</div>';
  try{
    const data=await accountApi('/account/orders',{method:'GET'});const orders=data.orders||[];
    target.innerHTML=orders.length?orders.map(order=>{
      const date=order.createdAt?new Date(order.createdAt).toLocaleDateString('fr-FR'):'';
      const items=(order.items||[]).map(item=>`<div>${escapeHtml(item.marque||'')} ${escapeHtml(item.nom||'')} · ${euro(item.prixVente||0)}</div>`).join('');
      return `<div class="account-order"><div class="account-order-head"><strong>${date||'Commande'}</strong><strong>${euro(order.total||0)}</strong></div><div class="account-order-items">${items||'Commande PayPal'}</div><div class="meta" style="margin-top:8px">Statut : ${escapeHtml(order.status||'')}</div></div>`;
    }).join(''):'<div class="empty">Aucune commande enregistrée sur ce compte.</div>';
  }catch(e){target.innerHTML=`<div class="account-status show error">${escapeHtml(e.message)}</div>`}
}
async function accountLogout(){
  try{await accountApi('/account/logout',{method:'POST'})}catch(_){}
  localStorage.removeItem(ACCOUNT_TOKEN_KEY);accountUser=null;updateAccountHeader();
  document.getElementById('accountLoggedIn').style.display='none';document.getElementById('accountLoggedOut').style.display='block';showAccountAuthTab('login');accountStatus('Vous êtes déconnecté.','ok');
}

async function readApiResponse(response){
  const raw=await response.text();
  let data={};
  try{data=raw?JSON.parse(raw):{}}catch(e){}
  return {raw,data};
}
function extractApiError(data,raw,fallback){
  return data?.details?.details?.[0]?.issue ||
         data?.details?.name ||
         data?.details?.message ||
         data?.message ||
         data?.error ||
         raw ||
         fallback;
}

function paypalMessage(text,type='info'){
  const el=document.getElementById('paypalStatus');
  if(!el) return;
  el.textContent=text;
  el.className='paypal-status show '+type;
}

async function loadPayPal(){
  try{
    const r=await fetch(WORKER_URL+'/paypal/config',{cache:'no-store'});
    if(!r.ok) throw new Error(await r.text());
    const cfg=await r.json();
    if(!cfg.clientId) throw new Error('Client ID PayPal absent.');
    paypalShippingReady=cfg.shippingPolicy==='mondial-relay-fr-4-under-50-v1';
    lotDiscountReady=cfg.lotDiscountPolicy==='upstyle-lot-v1';
    const lotOffer=document.getElementById('homeLotOffer');
    if(lotOffer) lotOffer.hidden=!lotDiscountReady;
    updateCart();

    await new Promise((resolve,reject)=>{
      if(window.paypal){resolve();return;}
      const s=document.createElement('script');
      s.src='https://www.paypal.com/sdk/js?client-id='+encodeURIComponent(cfg.clientId)+'&currency=EUR&intent=capture&components=buttons';
      s.onload=resolve;
      s.onerror=()=>reject(new Error('Impossible de charger PayPal.'));
      document.head.appendChild(s);
    });

    if(!window.paypal) throw new Error('SDK PayPal non disponible.');

    const commonActions = {
      createOrder: async ()=>{
        if(!cart.length) throw new Error('Le panier est vide.');
        if(!validCartStock()) throw new Error('Stock insuffisant : vérifiez votre panier.');
        if(cart.some(x=>cartQty(x)>1)) throw new Error('Pour une commande de plusieurs exemplaires, utilisez la commande par e-mail. Le paiement PayPal multiquantité n’est pas encore disponible.');

        const relayPoint=requireMondialRelayPoint();
        if(!relayPoint) throw new Error('Point Mondial Relay requis.');

        paypalMessage('Création de la commande…','info');

        if(cartShippingAmount()>0&&!paypalShippingReady) throw new Error('Pour inclure les frais de livraison, utilisez la commande par e-mail.');
        if(cart.some(item=>item.offerId)&&!cfg.offerCheckout) throw new Error("Le paiement des offres n’est pas encore disponible.");
        const expectedTotalCents=Math.round(cartTotalAmount()*100);
        const expectedShippingCents=Math.round(cartShippingAmount()*100);
        const response=await fetch(WORKER_URL+'/paypal/create-order',{
          method:'POST',
          headers:accountHeaders({'Content-Type':'application/json'}),
          body:JSON.stringify({
            items:cart.map(x=>x.id),
            offerId:cart.find(x=>x.offerId)?.offerId,
            mondialRelayPoint:relayPoint
          })
        });

        const parsed=await readApiResponse(response);
        const data=parsed.data;
        if(!response.ok){
          const detail=extractApiError(data,parsed.raw,`Erreur HTTP ${response.status}`);
          const debugId=data?.details?.debug_id ? ` — debug_id: ${data.details.debug_id}` : '';
          throw new Error(detail+debugId);
        }
        if(!data.id) throw new Error('Aucun identifiant de commande PayPal. Réponse: '+parsed.raw);
        if(paypalShippingReady && (data.currency!=='EUR'||data.totalCents!==expectedTotalCents||data.shippingCents!==expectedShippingCents)) throw new Error('Le montant confirmé par le serveur diffère du panier. Actualisez le catalogue avant de réessayer.');
        return data.id;
      },

      onApprove: async (data,actions)=>{
        paypalMessage('Validation du paiement…','info');

        const response=await fetch(
          WORKER_URL+'/paypal/capture-order/'+encodeURIComponent(data.orderID),
          {method:'POST',headers:accountHeaders()}
        );

        const result=await response.json().catch(()=>({}));

        if(!response.ok){
          const issue =
            result?.details?.details?.[0]?.issue ||
            result?.details?.name ||
            result?.details?.message ||
            result?.error ||
            'La capture du paiement a échoué.';
          const debugId = result?.details?.debug_id ? ` — debug_id: ${result.details.debug_id}` : '';

          if(issue === 'INSTRUMENT_DECLINED' && actions?.restart){
            return actions.restart();
          }

          throw new Error(issue + debugId);
        }

        paypalMessage('✅ Paiement confirmé. Merci pour votre commande !','ok');

        cart=[];
        localStorage.setItem('upstyle_cart_v2',JSON.stringify(cart));
        localStorage.removeItem(MONDIAL_RELAY_KEY);
        const relayField=document.getElementById('mondialRelayPoint');
        if(relayField) relayField.value='';
        updateCart();

        try{ await load(); }catch(_){}
      },

      onCancel: ()=>{
        paypalMessage('Paiement annulé. Aucun débit effectué.','info');
      },

      onError: err=>{
        console.error(err);
        paypalMessage('❌ '+(err?.message||'Erreur de paiement.'),'error');
      }
    };

    // Bouton PayPal
    const paypalButton = paypal.Buttons({
      fundingSource: paypal.FUNDING.PAYPAL,
      style:{
        layout:'vertical',
        shape:'rect',
        label:'paypal'
      },
      ...commonActions
    });

    if(paypalButton.isEligible()){
      await paypalButton.render('#paypal-button-container');
    }else{
      document.getElementById('paypal-button-container').innerHTML=
        '<div class="paypal-status show error">PayPal indisponible pour ce navigateur.</div>';
    }

    // Bouton carte bancaire
    const cardButton = paypal.Buttons({
      fundingSource: paypal.FUNDING.CARD,
      style:{
        layout:'vertical',
        shape:'rect',
        label:'pay'
      },
      ...commonActions
    });

    if(cardButton.isEligible()){
      await cardButton.render('#card-button-container');
    }else{
      document.getElementById('card-button-container').innerHTML=
        '<div class="paypal-status show info">Paiement par carte non disponible pour ce client ou ce compte PayPal.</div>';
    }

    paypalReady=true;

  }catch(e){
    console.error(e);
    paypalMessage('PayPal indisponible : '+e.message,'error');
  }
}

async function paypalDiagnostic(){
  try{
    paypalMessage('Test de connexion PayPal…','info');
    const r=await fetch(WORKER_URL+'/paypal/diagnostic?ts='+Date.now(),{cache:'no-store'});
    const parsed=await readApiResponse(r);
    if(!r.ok) throw new Error(extractApiError(parsed.data,parsed.raw,`HTTP ${r.status}`));
    paypalMessage(`✅ Worker OK — mode ${parsed.data.mode} — OAuth ${parsed.data.tokenObtained?'OK':'KO'}`,parsed.data.tokenObtained?'ok':'error');
  }catch(e){
    paypalMessage('❌ Diagnostic : '+e.message,'error');
  }
}

function order(){
  if(!cart.length) return;
  if(cart.some(item=>item.offerId)){alert("Utilisez PayPal pour commander au prix de votre offre acceptée.");return;}

  const relayPoint=requireMondialRelayPoint();
  if(!relayPoint) return;

  if(!validCartStock()){alert('Stock insuffisant : vérifiez votre panier.');return;}
  const total=cartTotalAmount();
  const body=[
    'Bonjour',
    '',
    'Je souhaite commander :',
    '',
    ...cart.map((x,i)=>`${i+1}. ${x.marque||''} ${x.nom}${x.taille?' - Taille '+x.taille:''} - Quantité : ${cartQty(x)} - ${euro(x.prixVente)} / unité - Sous-total : ${euro(Number(x.prixVente||0)*cartQty(x))}`),
    '',
    `Sous-total articles : ${euro(cartSubtotalAmount())}`,
    ...(cartLotAmount()>0?[`Remise par lot (${cartLotRate()} %) : ${euro(-cartLotAmount())}`]:[]),
    `Livraison Mondial Relay : ${euro(cartShippingAmount())}`,
    `Total avec livraison : ${euro(total)}`,
    '',
    'Point Mondial Relay / Locker choisi :',
    relayPoint,
    '',
    'Merci de me confirmer la disponibilité et de m’envoyer la facture ainsi que les instructions de paiement bancaire.',
    '',
    'Nom : ',
    'Téléphone : '
  ].join('\n');

  location.href='mailto:stephane@upstyle-destock.fr?subject='+
    encodeURIComponent('Commande Upstyle Destock')+
    '&body='+encodeURIComponent(body);
}

/* Zoom plein écran des photos + navigation galerie */
let zoomScale=1, zoomX=0, zoomY=0;
let zoomPointers=new Map();
let pinchStartDist=0, pinchStartScale=1;
let dragStartX=0, dragStartY=0, dragOriginX=0, dragOriginY=0;
let zoomGallery=[], zoomIndex=0;
let swipeStartX=0, swipeStartY=0, swipeMoved=false;

function applyZoom(){
  document.getElementById('zoomImg').style.transform=
    `translate(${zoomX}px,${zoomY}px) scale(${zoomScale})`;
}

function resetZoom(){
  zoomScale=1; zoomX=0; zoomY=0;
  applyZoom();
}

function updateZoomPhoto(){
  const img=document.getElementById('zoomImg');
  if(!zoomGallery.length) return;
  img.src=zoomGallery[zoomIndex];
  resetZoom();

  const counter=document.getElementById('zoomCounter');
  counter.textContent=`${zoomIndex+1} / ${zoomGallery.length}`;

  const showNav=zoomGallery.length>1;
  document.getElementById('zoomPrev').style.display=showNav?'block':'none';
  document.getElementById('zoomNext').style.display=showNav?'block':'none';
}

function openZoomGallery(productId,index=0){
  const p=products.find(x=>x.id===productId);
  if(!p || !Array.isArray(p.photos) || !p.photos.length) return;

  zoomGallery=p.photos.slice();
  zoomIndex=Math.max(0,Math.min(index,zoomGallery.length-1));

  document.getElementById('zoomViewer').classList.add('open');
  document.body.style.overflow='hidden';
  updateZoomPhoto();
}

function closeZoom(){
  const v=document.getElementById('zoomViewer');
  v.classList.remove('open');
  document.getElementById('zoomImg').src='';
  document.body.style.overflow='';
  zoomPointers.clear();
  zoomGallery=[];
  zoomIndex=0;
  resetZoom();
}

function nextZoomPhoto(e){
  e?.stopPropagation();
  if(zoomGallery.length<2) return;
  zoomIndex=(zoomIndex+1)%zoomGallery.length;
  updateZoomPhoto();
}

function prevZoomPhoto(e){
  e?.stopPropagation();
  if(zoomGallery.length<2) return;
  zoomIndex=(zoomIndex-1+zoomGallery.length)%zoomGallery.length;
  updateZoomPhoto();
}

const zoomStage=document.getElementById('zoomStage');
const zoomImg=document.getElementById('zoomImg');

zoomImg.addEventListener('dblclick', e=>{
  e.preventDefault();
  if(zoomScale===1){
    zoomScale=2.5;
  }else{
    zoomScale=1; zoomX=0; zoomY=0;
  }
  applyZoom();
});

zoomStage.addEventListener('wheel', e=>{
  e.preventDefault();
  const factor=e.deltaY<0 ? 1.18 : 0.85;
  zoomScale=Math.min(5,Math.max(1,zoomScale*factor));
  if(zoomScale===1){ zoomX=0; zoomY=0; }
  applyZoom();
},{passive:false});

zoomStage.addEventListener('pointerdown', e=>{
  zoomStage.setPointerCapture?.(e.pointerId);
  zoomPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});

  if(zoomPointers.size===1){
    dragStartX=e.clientX;
    dragStartY=e.clientY;
    dragOriginX=zoomX;
    dragOriginY=zoomY;
    swipeStartX=e.clientX;
    swipeStartY=e.clientY;
    swipeMoved=false;
  }else if(zoomPointers.size===2){
    const pts=[...zoomPointers.values()];
    pinchStartDist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
    pinchStartScale=zoomScale;
  }
});

zoomStage.addEventListener('pointermove', e=>{
  if(!zoomPointers.has(e.pointerId)) return;

  zoomPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});

  if(zoomPointers.size===2){
    const pts=[...zoomPointers.values()];
    const dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
    if(pinchStartDist>0){
      zoomScale=Math.min(5,Math.max(1,pinchStartScale*(dist/pinchStartDist)));
      if(zoomScale===1){ zoomX=0; zoomY=0; }
      applyZoom();
    }
  }else if(zoomPointers.size===1){
    const dx=e.clientX-swipeStartX;
    const dy=e.clientY-swipeStartY;
    if(Math.abs(dx)>8 || Math.abs(dy)>8) swipeMoved=true;

    if(zoomScale>1){
      zoomX=dragOriginX+(e.clientX-dragStartX);
      zoomY=dragOriginY+(e.clientY-dragStartY);
      applyZoom();
    }
  }
});

function endZoomPointer(e){
  const wasSingle = zoomPointers.size===1;
  const endX=e.clientX, endY=e.clientY;

  if(wasSingle && zoomScale===1 && swipeMoved){
    const dx=endX-swipeStartX;
    const dy=endY-swipeStartY;

    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)){
      if(dx<0) nextZoomPhoto();
      else prevZoomPhoto();
    }
  }

  zoomPointers.delete(e.pointerId);

  if(zoomPointers.size===1){
    const p=[...zoomPointers.values()][0];
    dragStartX=p.x; dragStartY=p.y;
    dragOriginX=zoomX; dragOriginY=zoomY;
  }else if(zoomPointers.size===0){
    pinchStartDist=0;
  }
}

zoomStage.addEventListener('pointerup',endZoomPointer);
zoomStage.addEventListener('pointercancel',endZoomPointer);

document.addEventListener('keydown',e=>{
  if(!document.getElementById('zoomViewer').classList.contains('open')) return;

  if(e.key==='Escape') closeZoom();
  else if(e.key==='ArrowRight') nextZoomPhoto();
  else if(e.key==='ArrowLeft') prevZoomPhoto();
});

async function subscribeArrivalAlert(event){
  event.preventDefault();

  const input=document.getElementById('arrivalEmail');
  const btn=document.getElementById('arrivalSubscribeBtn');
  const status=document.getElementById('arrivalSubscribeStatus');

  const email=String(input?.value||'').trim();
  if(!email) return;

  if(btn){
    btn.disabled=true;
    btn.textContent='Inscription…';
  }
  if(status){
    status.className='arrival-subscribe-status';
    status.textContent='';
  }

  try{
    const r=await fetch(WORKER_URL+'/newsletter/subscribe',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email})
    });

    const data=await r.json().catch(()=>({}));

    if(!r.ok){
      throw new Error(data.error || `HTTP ${r.status}`);
    }

    if(status){
      status.className='arrival-subscribe-status ok';
      status.textContent=data.alreadySubscribed
        ? '✓ Vous êtes déjà inscrit(e) aux alertes.'
        : '✓ Merci ! Vous recevrez les prochains nouveaux arrivages.';
    }

    if(input) input.value='';
  }catch(e){
    if(status){
      status.className='arrival-subscribe-status error';
      status.textContent='Impossible de vous inscrire : '+String(e.message||e);
    }
  }finally{
    if(btn){
      btn.disabled=false;
      btn.textContent='Je m’abonne';
    }
  }
}

load();
loadPayPal();
if(location.hash.startsWith('#offre=')) openAccount();






function updateScrollTopButton(){
  const btn=document.getElementById('scrollTopBtn');
  if(!btn) return;

  // Afficher après environ 2 à 3 lignes de produits / ~900 px de scroll.
  const threshold=Math.max(700, window.innerHeight*0.9);
  btn.classList.toggle('show', window.scrollY > threshold);
}

window.addEventListener('scroll', updateScrollTopButton, {passive:true});
window.addEventListener('resize', updateScrollTopButton);

document.addEventListener('click', e=>{
  const btn=e.target.closest && e.target.closest('#scrollTopBtn');
  if(!btn) return;
  window.scrollTo({top:0,behavior:'smooth'});
});

document.addEventListener('DOMContentLoaded', updateScrollTopButton);
updateScrollTopButton();
