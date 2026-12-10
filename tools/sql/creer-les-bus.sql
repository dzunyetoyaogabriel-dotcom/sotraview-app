-- SOTRAVIEW — créer les bus et leurs jetons (à lancer dans l'éditeur SQL de Lovable Cloud).
--
-- 1) Lancer d'abord cette requête pour voir les codes des lignes :
--      select code, name from bus_lines order by code;
-- 2) Remplacer CODE_LIGNE ci-dessous (2 fois) par le code de la ligne où roulera le bus.
-- 3) Lancer les deux lignes "select * from create_bus_device".
--
-- IMPORTANT : chaque résultat affiche un jeton de 64 caractères, UNE SEULE FOIS.
-- Le copier tout de suite. Perdu ? Relancer la ligne du bus : nouveau jeton,
-- l'ancien cesse de marcher.
-- Le dernier paramètre (false) = bus réel, pas simulé : ne pas le changer.

select * from create_bus_device('BUS-02', 'Boîtier SOTRAVIEW', 'CODE_LIGNE', false);
select * from create_bus_device('BUS-01', 'Bus de test (simulateur)', 'CODE_LIGNE', false);
