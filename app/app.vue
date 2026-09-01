<template>
  <div class="app">
    <NuxtPage />
  </div>
</template>

<style>
/* ═══════════════════════════════════════════════════════════════════
   DESIGN SYSTEM — Refactoring UI Principles
   ═══════════════════════════════════════════════════════════════════ */

/* ─── Color Palette (no rgba, explicit hex) ───────────────────── */
:root {
  /* Greys — 10 shades */
  --grey-50: #FAFAFA;
  --grey-100: #F4F4F5;
  --grey-200: #E4E4E7;
  --grey-300: #D4D4D8;
  --grey-400: #A1A1AA;
  --grey-500: #71717A;
  --grey-600: #52525B;
  --grey-700: #3F3F46;
  --grey-800: #27272A;
  --grey-900: #18181B;
  --grey-950: #09090B;

  /* Primary (Rose) — 8 shades */
  --primary-50: #FFF1F2;
  --primary-100: #FFE4E6;
  --primary-200: #FECDD3;
  --primary-300: #FDA4AF;
  --primary-400: #FB7185;
  --primary-500: #F43F5E;
  --primary-600: #E11D48;
  --primary-700: #BE123C;
  --primary-800: #9F1239;
  --primary-900: #881337;

  /* Gold accent */
  --gold-400: #FBBF24;
  --gold-500: #F59E0B;
  --gold-600: #D97706;

  /* Semantic */
  --green-500: #22C55E;
  --purple-500: #A855F7;

  /* Surface */
  --bg: var(--grey-950);
  --surface: var(--grey-900);
  --surface-hover: var(--grey-800);
  --border: var(--grey-800);
  --border-subtle: var(--grey-800);
}

/* ─── Typography Scale (hand-crafted, 25% jumps) ──────────────── */
:root {
  /* Sizes */
  --text-xs: 0.75rem;    /* 12px */
  --text-sm: 0.875rem;   /* 14px */
  --text-base: 1rem;     /* 16px */
  --text-lg: 1.25rem;    /* 20px — 25% jump from 16 */
  --text-xl: 1.5rem;     /* 24px — 20% from 20 */
  --text-2xl: 1.875rem;  /* 30px */
  --text-3xl: 2.25rem;   /* 36px */

  /* Weights — only two */
  --weight-normal: 400;
  --weight-bold: 700;

  /* Line heights — inverse proportion */
  --leading-tight: 1.1;   /* for large headlines */
  --leading-snug: 1.3;    /* for h2/h3 */
  --leading-normal: 1.6;  /* for body */
}

/* ─── Spacing Scale (systematic, 25%+ jumps) ─────────────────── */
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;
}

/* ─── Shadows (subtle, functional only) ──────────────────────── */
:root {
  --shadow-sm: 0 1px 2px 0 rgba(0,0,0,0.3);
  --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.3), 0 2px 4px -2px rgba(0,0,0,0.2);
  --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.4), 0 4px 6px -4px rgba(0,0,0,0.3);
}

/* ─── Reset ──────────────────────────────────────────────────── */
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html {
  font-size: 16px;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  font-weight: var(--weight-normal);
  line-height: var(--leading-normal);
  color: var(--grey-100);
  background: var(--bg);
  min-height: 100vh;
}

/* ─── Utility Classes ────────────────────────────────────────── */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0,0,0,0);
  border: 0;
}
</style>
