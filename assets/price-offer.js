export function openPriceOffer(product, endpoint){
  if(document.getElementById('priceOfferDialog')) return;
  const dialog=document.createElement('dialog');
  dialog.id='priceOfferDialog';
  dialog.style.cssText='width:min(440px,calc(100% - 32px));max-height:85vh;border:1px solid #ddd;border-radius:16px;padding:22px;color:#171717;background:#fff';
  dialog.setAttribute('aria-labelledby','priceOfferTitle');
  dialog.innerHTML=`
    <form style="display:grid;gap:12px">
      <h2 id="priceOfferTitle" style="margin:0">Faire une offre (raisonnable 😉)</h2>
      <p data-product style="margin:0"></p>
      <label>Votre offre (€)<input name="amount" type="number" min="0.01" step="0.01" required></label>
      <label>Votre nom<input name="name" autocomplete="name" maxlength="120" required></label>
      <label>Votre e-mail<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <label>Commentaire (facultatif)<textarea name="comment" rows="3" maxlength="1500"></textarea></label>
      <input name="website" type="text" tabindex="-1" autocomplete="off" hidden>
      <p role="status" style="margin:0">Upstyle vous répondra par e-mail.</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        <button type="submit" class="primary" style="background:#ffd400;color:#171717;border:0;border-radius:8px;padding:10px 14px;font-weight:800">Envoyer l’offre</button>
        <button type="button" data-close>Fermer</button>
      </div>
    </form>`;
  for(const field of dialog.querySelectorAll('label input,label textarea')){
    field.style.cssText='display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px;border:1px solid #aaa;border-radius:6px';
  }
  dialog.querySelector('[data-product]').textContent=[product.marque,product.nom].filter(Boolean).join(' — ');
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  const form=dialog.querySelector('form');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('[type=submit]');
    const status=form.querySelector('[role=status]');
    if(button.disabled) return;
    const values=new FormData(form);
    const cents=Math.round(Number(values.get('amount'))*100);
    const name=String(values.get('name')).trim();
    if(!Number.isSafeInteger(cents)||cents<1||!name){
      status.textContent='Saisissez un montant valide et votre nom.';
      return;
    }
    const comment=String(values.get('comment')).trim();
    const question='Offre de prix Upstyle : '+(cents/100).toFixed(2)+' EUR'+(comment?'\nCommentaire du client : '+comment:'');
    button.disabled=true;
    status.textContent='Envoi de votre offre…';
    try{
      const token=localStorage.getItem("upstyle_account_token");
      const response=await fetch(endpoint,{
        method:'POST',
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body:JSON.stringify({productId:product.id,name,email:String(values.get('email')).trim(),question,website:String(values.get('website'))})
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||result.ok===false) throw Error(result.error||'Le serveur n’a pas confirmé l’envoi.');
      status.textContent='Offre envoyée. Upstyle vous répondra par e-mail.';
    }catch(error){
      status.textContent='Envoi impossible. '+error.message;
      button.disabled=false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}
