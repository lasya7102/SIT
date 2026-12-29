// Apply the saved theme BEFORE React loads, so there is no white flash on refresh.
// Kept as a separate file (not inline in index.html) so the server's Content-Security-Policy can stay strict.
try {
  var saved = localStorage.getItem('theme');
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
