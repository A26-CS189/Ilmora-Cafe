export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Stitch Ilmora Gamified Loyalty Tokens
        primary: {
          DEFAULT: "#286B80",
          dark: "#005367",
          soft: "#EAF5F8",
          foreground: "#FFFFFF"
        },
        secondary: {
          DEFAULT: "#5CAAC4",
          dark: "#00677F",
          foreground: "#FFFFFF"
        },
        cream: {
          DEFAULT: "#E8D2B5",
          soft: "#F6DFC2",
          dark: "#584933"
        },
        espresso: {
          DEFAULT: "#2C1810",
          soft: "#3D2314",
          legacy: "#6F4E37"
        },
        canvas: {
          DEFAULT: "#F7FAFB",
          warm: "#FFF8F6"
        },
        danger: {
          DEFAULT: "#BA1A1A",
          soft: "#FFDAD6",
          foreground: "#93000A"
        },
        // Legacy compatibility tokens for customer preview
        espressodark: "#5A3E2B",
        deepbrown: "#5C3D28",
        darkbar: "#3E2718",
        iceblue: "#DCE6F7",
        mist: "#EEF2FA",
        peri: "#286B80",
        peridark: "#005367",
        charcoal: "#2C1810",
        mutedslate: "#40484C"
      },
      fontFamily: {
        jakarta: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", '"Plus Jakarta Sans"', "system-ui", "sans-serif"]
      },
      boxShadow: {
        soft: "0 8px 24px -4px rgba(40, 107, 128, 0.08), 0 2px 6px -1px rgba(44, 24, 16, 0.04)",
        card: "0 4px 16px -2px rgba(40, 107, 128, 0.06), 0 1px 4px rgba(44, 24, 16, 0.03)",
        elevated: "0 14px 32px -6px rgba(40, 107, 128, 0.14), 0 4px 12px -2px rgba(44, 24, 16, 0.06)"
      }
    }
  },
  plugins: []
};
