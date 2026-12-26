/* Written in old JavaScript on purpose: it has to run where the rest of Wildpile can't. */
(function () {
  var ok = window.WebSocket && window.HTMLDialogElement && Array.prototype.findLast && window.CSS && CSS.supports && CSS.supports('width', '1cqw');
  if (ok) return;
  // Placed outside <body>, so React can't draw over it in a browser that is only slightly too old.
  var cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:999;overflow:auto;background:#f5f1fb;color:#2a1a3e';
  cover.innerHTML = '<main class="page"><h1>This browser is too old for Wildpile</h1><p>Update it, or open the same address in a current Chrome, Safari, Edge or Firefox.</p></main>';
  document.documentElement.appendChild(cover);
})();
