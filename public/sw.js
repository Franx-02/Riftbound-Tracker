// Service worker de la app: el de Angular (ngsw-worker.js) con una excepción delante.
//
// Las conexiones de Firebase (Firestore en directo, login) no pasan por él: el de Angular
// las intercepta, falla con las de larga duración ("Un ServiceWorker ha interceptado la
// solicitud y encontrado un error inesperado") y de paso deja la app sin red a medias.
// Este listener va antes que el de Angular y, sin respondWith, el navegador las hace solo.
self.addEventListener('fetch', (evento) => {
  const host = new URL(evento.request.url).hostname;
  if (host.endsWith('googleapis.com') || host.endsWith('firebaseapp.com')) {
    evento.stopImmediatePropagation();
  }
});

importScripts('./ngsw-worker.js');
