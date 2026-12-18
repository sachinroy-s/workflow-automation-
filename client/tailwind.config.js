/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        app: 'var(--bg-app)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        border: 'var(--border-color)',
        primary: {
          DEFAULT: '#6366F1',
          hover: '#4F46E5',
          soft: 'rgba(99, 102, 241, 0.12)',
        },
        accent: '#22D3EE',
        success: '#10B981',
        warning: '#F59E0B',
        error: '#EF4444',
        info: '#3B82F6',
        content: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        node: {
          trigger: '#F59E0B',
          logic: '#8B5CF6',
          data: '#06B6D4',
          action: '#3B82F6',
          ai: '#D946EF',
        },
      },
      borderRadius: {
        card: '10px',
        panel: '12px',
      },
    },
  },
  plugins: [],
};
