import type { ViteUserConfig } from 'vitest/config';

const config: ViteUserConfig = {
	test: {
		coverage: {
			provider: 'v8',
			include: ['src/**/*.ts'],
			thresholds: { 100: true },
		},
	},
};

export default config;
