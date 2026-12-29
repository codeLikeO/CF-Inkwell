/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Noto Sans SC"',
          '"Noto Sans CJK SC"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        serif: [
          '"Noto Serif SC"',
          '"Noto Serif CJK SC"',
          '"Source Han Serif SC"',
          '"Songti SC"',
          '"STSong"',
          '"SimSun"',
          'Georgia',
          'serif',
        ],
        display: [
          '"Playfair Display"',
          '"Noto Serif SC"',
          '"Noto Serif CJK SC"',
          'Georgia',
          'serif',
        ],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        paper: {
          DEFAULT: "hsl(var(--paper))",
          foreground: "hsl(var(--paper-foreground))",
        },
        amberink: {
          DEFAULT: "hsl(var(--amber-ink))",
        },
      },
      boxShadow: {
        book: "0 18px 40px -12px rgba(25, 25, 28, 0.24), 0 4px 12px -2px rgba(25, 25, 28, 0.12)",
        "book-hover": "0 28px 56px -14px rgba(25, 25, 28, 0.34), 0 8px 20px -4px rgba(25, 25, 28, 0.16)",
        desk: "0 30px 80px -20px rgba(10, 10, 12, 0.45), 0 12px 28px -8px rgba(10, 10, 12, 0.25)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
