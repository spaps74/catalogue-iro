# Publication SEO Upstyle

Le workflow génère les pages produits et catégories, sitemap.xml et merchant.xml à partir de produits.json, à chaque push sur main et quotidiennement. Il publie un artefact Pages, sans commit automatique ni modification du Worker.

Activation unique : Settings > Pages > Build and deployment > Source > GitHub Actions. Puis Actions > Upstyle - Publication SEO automatique > Run workflow si nécessaire. Vérifier le domaine personnalisé www.upstyle-destock.fr, conservé dans CNAME. Ne pas supprimer les DNS.

Merchant Center : ajouter https://www.upstyle-destock.fr/merchant.xml en source de données par URL (France, français, EUR), configurer livraison et retours. Les colis perdus, articles indisponibles et fiches sans état connu, photo ou prix valable sont exclus. Les GTIN sont transmis uniquement si le chiffre de contrôle est valide. Le prix public de référence n'est pas envoyé comme prix promotionnel. Les identifiants longs sont hachés de façon stable. Les attributs complémentaires doivent être renseignés si Google les exige.

Les pages et flux reflètent le dernier produits.json publié sur GitHub ; les modifications conservées uniquement dans le Worker ne sont pas récupérées. Pour revenir au déploiement d'origine : Settings > Pages > Source > Deploy from a branch > main / (root).
