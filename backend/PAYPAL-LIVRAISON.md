# Mise à jour du Worker PayPal — Mondial Relay

Le Worker du dépôt backend/worker.js ne contient pas PayPal et ne doit pas être déployé à la place du Worker actif soft-tree-927f. Les instructions ci-dessous sont une modification ciblée, à adapter à la version active. Ne pas remplacer le Worker complet par une ancienne copie.

## 1. Calcul au serveur dans POST /paypal/create-order

Après validation du stock et sélection des produits depuis produits.json, calculer en centimes (le front ne fournit pas de prix faisant foi). Le code existant utilise des quantités de 1 et déduplique les ID ; conserver cette logique tant que la prise en charge des quantités n'a pas été vérifiée.

```js
const prices = selected.map(p => Math.round(Number(p.prixVente) * 100));
if (!prices.length || prices.some(n => !Number.isSafeInteger(n) || n <= 0)) {
  return json({error:"Montant invalide"},400);
}
const subtotalCents = prices.reduce((sum,n)=>sum+n,0);
const shippingCents = subtotalCents < 5000 ? 400 : 0;
const totalCents = subtotalCents + shippingCents;
const total = totalCents / 100;
```

Remplacer le bloc amount de purchase_units (et non les prix unitaires) :

```js
amount: {
  currency_code:"EUR",
  value:(totalCents/100).toFixed(2),
  breakdown:{
    item_total:{currency_code:"EUR",value:(subtotalCents/100).toFixed(2)},
    shipping:{currency_code:"EUR",value:(shippingCents/100).toFixed(2)}
  }
}
```

Les unit_amount doivent correspondre aux prix arrondis au centime. Conserver les items et mondialRelayPoint existants, et enregistrer le total incluant les frais de livraison dans checkout_links et les confirmations. Vérifier aussi le montant de la transaction PayPal capturée par rapport à celui enregistré pour cette commande, et conserver les mécanismes de stock, d'e-mail et d'idempotence existants.

Après une création PayPal réussie, renvoyer :

```js
return json({id:paypalData.id,currency:"EUR",totalCents,shippingCents},200);
```

## 2. Activation

Seulement lorsque l'ensemble des modifications et des tests du Worker sont terminés, ajouter au JSON de GET /paypal/config le champ shippingPolicy: "mondial-relay-fr-4-under-50-v1", sans retirer clientId ni mode. Le front ne permet pas de payer sous 50 € tant que ce champ n'est pas annoncé. Le front vérifie également le total et les frais renvoyés par le serveur avant de remettre l'ID de commande au SDK PayPal.

## 3. Tests sans débit réel

Utiliser un Worker de test avec PayPal sandbox, en isolant les écritures catalogue et commandes de production. Vérifier les paniers 10 € -> 14 €, 49,99 € -> 53,99 €, 50 € -> 50 €, 65 € -> 65 €, les paniers multi-produits et les modifications de panier. Vérifier le détail PayPal, le montant de la capture, la facture et le stock. Ne pas activer les paiements multiquantité dans ce correctif.

Référence API : https://developer.paypal.com/api/orders/v2/definitions/purchase_unit
