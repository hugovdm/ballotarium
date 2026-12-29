<template>
  <div class="app">
    <NuxtRouteAnnouncer />
    <header>
      <NuxtLink to="/" class="brand">Ballotarium</NuxtLink>
      <ElectionSwitcher />
    </header>
    <main>
      <NuxtPage />
    </main>
  </div>
</template>
