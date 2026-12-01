export const THEME_KEY = 'safepoint.workbench-theme.v1';

export function ThemeScript() {
  if (process.env.NODE_ENV === 'development') return null;
  const source = `try {
  var theme = localStorage.getItem(${JSON.stringify(THEME_KEY)});
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch (error) {}`;
  return <script dangerouslySetInnerHTML={{ __html: source }} />;
}
