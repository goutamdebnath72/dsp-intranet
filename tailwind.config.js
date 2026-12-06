/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // These are helpers outside components that draw markup with Tailwind classes (the sticky toast's close button, the search highlighter). Without these
    // folders their classes are never generated and the markup is drawn unstyled.
    "./src/lib/ui/**/*.{ts,tsx}",
    "./src/lib/utils/**/*.{ts,tsx}",
    // These are the topics of the search bar's tools (calculators, converters, readers, guides). Each folder draws its own cards, so without this line none of their classes would be generated.
    "./src/tools/**/*.{ts,tsx}",
    // The pieces shared with ESS and IMS (dsp-shared) are TypeScript source drawn with Tailwind classes (the picture chooser's window): without this line their classes are never generated.
    "./node_modules/dsp-shared/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      // I made the LIVE pill's light blink dim to about two thirds and come back, slowly, so that it is seen without being tiring.
      keyframes: {
        livepulse: { "0%, 100%": { opacity: "1" }, "50%": { opacity: "0.55" } },
      },
      animation: {
        livepulse: "livepulse 2.2s ease-in-out infinite",
      },
      screens: {
        "lg-custom": "1500px",
        "xl-custom": "1800px",
      },
      colors: {
        primary: {
          50: "var(--color-primary-50)",
          100: "var(--color-primary-100)",
          200: "var(--color-primary-200)",
          300: "var(--color-primary-300)",
          400: "var(--color-primary-400)",
          500: "var(--color-primary-500)",
          600: "var(--color-primary-600)",
          700: "var(--color-primary-700)",
          800: "var(--color-primary-800)",
          900: "var(--color-primary-900)",
          950: "var(--color-primary-950)",
        },
        neutral: {
          50: "var(--color-neutral-50)",
          100: "var(--color-neutral-100)",
          200: "var(--color-neutral-200)",
          300: "var(--color-neutral-300)",
          400: "var(--color-neutral-400)",
          500: "var(--color-neutral-500)",
          600: "var(--color-neutral-600)",
          700: "var(--color-neutral-700)",
          800: "var(--color-neutral-800)",
          900: "var(--color-neutral-900)",
          950: "var(--color-neutral-950)",
        },
        "link-blue": "var(--color-link-blue)",
        // The colour NAMES the shared pieces use (text-ink, border-line, bg-card-solid ...): the same names, and the same light values, as ESS's and IMS's stylesheets. The intranet is light only, so there is no dark set.
        ink: "rgb(11 42 63 / <alpha-value>)",
        "ink-soft": "rgb(74 98 117 / <alpha-value>)",
        line: "rgb(14 116 144 / 0.14)",
        "card-solid": "rgb(255 255 255 / <alpha-value>)",
        page: "#f4f9fd",
      },
      fontFamily: {
        sans: ["var(--font-poppins)"],
        heading: ["var(--font-source-sans)"],
      },
    },
  },
  plugins: [],
};
