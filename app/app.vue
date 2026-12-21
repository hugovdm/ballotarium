<template>
  <div class="app">
    <NuxtRouteAnnouncer />
    <header>
      <NuxtLink to="/" class="brand">Ballotarium</NuxtLink>
    </header>
    <main>
      <NuxtPage />
    </main>
  </div>
</template>

<style>
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #111; background: #fafafa; line-height: 1.4; }
header { padding: 0.75rem 1rem; background: #1e3a8a; }
.brand { color: #fff; font-weight: 700; text-decoration: none; font-size: 1.1rem; }
main { max-width: 1000px; margin: 0 auto; padding: 1rem; }
section { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
h1 { font-size: 1.4rem; margin: 0 0 1rem; }
h2 { font-size: 1.1rem; margin: 0 0 0.75rem; }
button, .button { font: inherit; padding: 0.4rem 0.8rem; border-radius: 6px; border: 1px solid #1e3a8a; background: #fff; color: #1e3a8a; cursor: pointer; }
button.primary { background: #1e3a8a; color: #fff; }
button.danger { border-color: #b91c1c; color: #b91c1c; }
button:disabled { opacity: 0.5; cursor: default; }
input[type=text], textarea { font: inherit; width: 100%; padding: 0.4rem; border: 1px solid #d1d5db; border-radius: 6px; }
textarea { font-family: ui-monospace, monospace; font-size: 0.85rem; }
.row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.muted { color: #666; font-size: 0.9rem; }
.error { color: #b91c1c; }
</style>
