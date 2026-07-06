import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'

import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { aliases, mdi } from 'vuetify/iconsets/mdi'

export default createVuetify({
  components,
  directives,
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi },
  },
  theme: {
    defaultTheme: 'dark',
    themes: {
      dark: {
        dark: true,
        colors: {
          background: '#0e1116',
          surface: '#151a21',
          'surface-bright': '#1d242e',
          'surface-variant': '#232b36',
          'on-surface-variant': '#ffffff',
          primary: '#5c9dff',
          secondary: '#8e7cff',
          success: '#3ddc97',
          warning: '#ffb454',
          error: '#ff6b6b',
          info: '#4cc9f0',
        },
      },
    },
  },
})
