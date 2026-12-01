const SOURCE = `
(function () {
  var root = document.documentElement;
  function apply() {
    var ratio = window.devicePixelRatio || 1;
    root.style.setProperty('--dp', 1 / ratio + 'px');
    window
      .matchMedia('(resolution: ' + ratio + 'dppx)')
      .addEventListener('change', apply, { once: true });
  }
  apply();
})();
`.trim();

export function DevicePixelScript() {
  return <script dangerouslySetInnerHTML={{ __html: SOURCE }} />;
}
