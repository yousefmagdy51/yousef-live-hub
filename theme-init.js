// Applies the saved light/dark theme before first paint (no flash of the
// default theme). Shared by the app shell and the legal pages.
(function () {
  try {
    var saved = window.localStorage.getItem('ylh-theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f2f6fc' : '#070b14');
  } catch (error) {
    // Storage can be blocked (private mode); the default dark theme is used.
  }
})();
