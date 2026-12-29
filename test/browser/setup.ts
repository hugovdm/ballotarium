// Site styles, plus one bundled font everywhere, so screenshots don't depend
// on the fonts installed on the machine running the tests.
import '~/assets/css/main.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';

const style = document.createElement('style');
style.textContent = `
  *, *::before, *::after { font-family: 'Inter', sans-serif !important; }
  body { background: #fafafa; }
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
`;
document.head.appendChild(style);

// Wait for the web font before any screenshot is taken.
await document.fonts.ready;
