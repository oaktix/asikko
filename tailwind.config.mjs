export default {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx}",
    "./src/components/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class", // supports system via class toggling
  theme: {
    extend: {
      colors: {
        // Asikko brand palette — purple major, orange accent, no gradients
        background: "var(--background, #FEFEFE)",
        foreground: "var(--foreground, #252236)",
        primary: "var(--primary, #9432F9)",
        secondary: "var(--secondary, #8155AD)",
        muted: "var(--muted, #8155AD)",
        accent: "var(--accent, #FF5C00)",
        card: "var(--card, #FEFEFE)",
        border: "var(--border, #E4E2EB)",
        input: "var(--input, #F2F0F6)",
        ring: "var(--ring, #9432F9)",
        destructive: "var(--destructive, #FF5C00)",
        success: "var(--success, #8155AD)",
        warning: "var(--warning, #FF5C00)",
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
};