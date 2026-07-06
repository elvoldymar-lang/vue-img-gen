<script setup lang="ts">
defineProps<{
  title: string
  icon?: string
}>()
</script>

<template>
  <section class="pa-4">
    <div class="d-flex align-center mb-3">
      <v-icon v-if="icon" :icon="icon" size="15" class="mr-2 panel-icon" />
      <span class="panel-title">{{ title }}</span>
      <v-spacer />
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>

<style scoped>
.panel-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.panel-icon {
  color: rgba(var(--v-theme-on-surface), 0.45);
}
</style>
