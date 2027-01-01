// No automatic page reload: active wash forms must not be interrupted.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {scope:'/', updateViaCache:'none'})
      .catch(error => console.warn('PWA registration unavailable', error.name));
  }, {once:true});
}
