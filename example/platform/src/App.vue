<script setup>
import { onMounted } from 'vue';
import AppHeader from './components/AppHeader.vue';
import AppFooter from './components/AppFooter.vue';
import ClayInspectorDrawer from './components/ClayInspectorDrawer.vue';
import { layoutStyles as ls } from './styles/global.css.js';
import { useAppStore } from './stores/appStore.js';

const store = useAppStore();

onMounted(() => {
  void store.bootstrap();
});
</script>

<template>
  <div :class="ls.appShell">
    <AppHeader />
    <main :class="ls.mainArea">
      <router-view />
    </main>
    <AppFooter />
    <ClayInspectorDrawer />
  </div>
</template>
