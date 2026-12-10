// Identifiant de CETTE version de l'appli. Il est fixé au moment du build
// (voir vite.config.ts) et change donc à chaque déploiement : c'est ce qui
// permet à une appli déjà installée de savoir qu'une nouvelle version existe.
// Si la valeur n'est pas injectée (ex. configuration différente), on retombe
// sur "dev" et la détection par version est simplement désactivée.
declare const __APP_BUILD__: string | undefined;

export const APP_BUILD: string = typeof __APP_BUILD__ !== "undefined" ? __APP_BUILD__ : "dev";
