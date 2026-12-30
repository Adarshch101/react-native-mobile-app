import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: {
    __DEV__: 'false',
  },
  resolve: {
    alias: {
      'react-native': 'react-native-web',
    },
  },
  test: {
    environment: 'node',
    server: {
      deps: {
        inline: true,
      },
    },
  },
});
