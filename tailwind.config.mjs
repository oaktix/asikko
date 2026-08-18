import { type Config } from "tailwindcss";

export default {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx}",
    "./src/components/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class", // supports system via class toggling
  theme: {
    extend: {
      colors: {
        // Apple-inspired palette with light/dark mode support
        background: "var(--background, #FFFFFF)",
        foreground: "var(--foreground, #111111)",
        primary: "var(--primary, #0249E1)",
        secondary: "var(--secondary, #80B0EC)",
        muted: "var(--muted, #80B0EC)",
        accent: "var(--accent, #EE3D5A)",
        card: "var(--card, #FFFFFF)",
        border: "var(--border, #E5E7EB)",
        input: "var(--input, #F3F4F6)",
        ring: "var(--ring, #0249E1)",
        destructive: "var(--destructive, #EF4444)",
        success: "var(--success, #10B981)",
        warning: "var(--warning, #F59E0B)",
        
        // Gradient colors
        gradientStart: "var(--gradient-start, #0249E1)",
        gradientEnd: "var(--gradient-end, #EE3D5A)",
      },
      borderRadius: {
        lg: "var(--radius, 0.5rem)",
        md: "calc(var(--radius, 0.5rem) - 2px)",
        sm: "calc(var(--radius, 0.5rem) - 4px)",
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
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;