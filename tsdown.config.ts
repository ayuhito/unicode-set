import type { UserConfig } from 'tsdown';

const config: UserConfig = {
	entry: ['src/index.ts', 'src/css.ts', 'src/hex.ts'],
	platform: 'neutral',
	failOnWarn: true,
	target: 'es2022',
	dts: { generator: 'oxc' },
};

export default config;
