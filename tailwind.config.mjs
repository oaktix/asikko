export default {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx}",
    "./src/components/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class", // supports system via class toggling
  theme: {
    extend: {
      colors: {
        // ASIKKO Official Brand Identity + Revolut Editorial Scale
        background: "var(--bg, #F5F0E8)",
        foreground: "var(--fg, #0D0D0D)",
        primary: "var(--primary, #FF3D1F)",
        secondary: "var(--secondary, #3D6B4A)",
        muted: "var(--muted, #7A7570)",
        accent: "var(--accent, #F0C040)",
        card: "var(--surface, #F5F0E8)",
        border: "var(--border, #E0DAD0)",
        input: "var(--input, #EFE9DE)",
        ring: "var(--ring, #FF3D1F)",
        destructive: "var(--destructive, #FF3D1F)",
        success: "var(--success, #3D6B4A)",
        warning: "var(--warning, #F0C040)",
        flame: "#FF3D1F",
        bamboo: "#3D6B4A",
        gold: "#F0C040",
        "panda-black": "#0D0D0D",
        "panda-mid": "#1A1A1A",
        "panda-ivory": "#F5F0E8",

        // Revolut Surface Ladder (Luminance depth without drop-shadows)
        "canvas-dark": "#000000",
        "canvas-light": "#F5F0E8",
        "surface-deep": "#0A0A0A",
        "surface-elevated": "#16181A",
        "surface-soft-dark": "#1F2226",
        "surface-soft-light": "#EFEAE1",
        "hairline-dark": "rgba(255, 255, 255, 0.10)",
        "hairline-light": "rgba(0, 0, 0, 0.08)",
      },
      borderRadius: {
        lg: "var(--radius, 0.5rem)",
        md: "calc(var(--radius, 0.5rem) - 2px)",
        sm: "calc(var(--radius, 0.5rem) - 4px)",
        card: "20px",
        mockup: "28px",
        input: "12px",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-height)" },
          to: { height: 0 },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        gradient: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        shimmer: "shimmer 2.5s infinite",
        gradient: "gradient 6s ease infinite",
      },
    },
  },
  plugins: [],
};