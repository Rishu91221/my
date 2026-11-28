/**
 * Runs before first paint so a returning visitor never sees the wrong theme flash.
 * Sets data-theme only when the visitor has explicitly chosen one. With no stored choice the
 * attribute stays absent and globals.css follows the operating-system setting.
 * The script text is a constant. It contains no user input.
 */
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />;
}
