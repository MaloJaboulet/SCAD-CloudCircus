// Bundles the Spin entry with esbuild and componentizes it into a WASM component.
// Based on the official Spin http-ts template.
import { build } from 'esbuild';
import { SpinEsbuildPlugin } from '@spinframework/build-tools/plugins/esbuild';

const debug = process.argv.includes('--debug');

await build({
	entryPoints: ['./src/entry/spin.ts'],
	outfile: './build/bundle.js',
	bundle: true,
	format: 'esm',
	platform: 'browser',
	sourcemap: true,
	minify: false,
	resolveExtensions: ['.ts', '.js'],
	plugins: [
		await SpinEsbuildPlugin({
			componentize: {
				debug,
				output: './dist/backend-wasm.wasm',
				initLocation: 'http://backend-wasm.localhost',
			},
		}),
	],
});
