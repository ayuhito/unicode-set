import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'tsdown';

// Build separate consumers so the bundler can't move their dependencies into shared chunks.
async function bundle(entry, budget) {
	const { bundles } = await build({
		config: false,
		entry: [entry],
		platform: 'neutral',
		target: 'es2022',
		clean: false,
		write: false,
		minify: true,
		logLevel: 'warn',
		failOnWarn: true,
	});
	const [chunk] = bundles[0].chunks;
	assert.equal(chunk.type, 'chunk');
	const bytes = gzipSync(chunk.code).length;
	console.log(`${entry}: ${bytes} bytes gzipped`);
	assert.ok(
		bytes <= budget,
		`${entry} exceeds ${budget} bytes; check tree shaking`,
	);
	const consumer = await import(
		`data:text/javascript;base64,${Buffer.from(chunk.code).toString('base64')}`
	);
	const rendered = (name) =>
		chunk.modules[fileURLToPath(import.meta.resolve(name))]?.renderedExports;
	return { consumer, rendered };
}

const text = await bundle('test/consumer.mjs', 1_600);
assert.equal(text.consumer.count('A😀A'), 2);
assert.equal(text.rendered('@ayuhito/unicode-set/css'), undefined);
assert.equal(text.rendered('@ayuhito/unicode-set/hex'), undefined);

const hex = await bundle('test/hex-consumer.mjs', 256);
assert.equal(hex.consumer.encode(65), '41');
assert.equal(hex.rendered('@ayuhito/unicode-set/css'), undefined);
assert.deepEqual(hex.rendered('@ayuhito/unicode-set/hex'), ['format']);

const css = await bundle('test/css-consumer.mjs', 1_920);
assert.equal(css.consumer.count('U+41-5a'), 26);
assert.equal(css.rendered('@ayuhito/unicode-set/hex'), undefined);
assert.deepEqual(css.rendered('@ayuhito/unicode-set/css'), ['parse']);
