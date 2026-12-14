/**
 * Webpack configuration for Blakol Configurator.
 *
 * Extends the @wordpress/scripts default config with the plugin's entries,
 * versioned output filenames and a few plugin overrides. Each bundle gets a
 * `*.asset.php` sidecar from DependencyExtractionWebpackPlugin.
 */

const fs = require('fs');
const path = require('path');
const rtlcss = require('rtlcss');
const webpack = require('webpack');
const defaultConfig = require('@wordpress/scripts/config/webpack.config');
const DependencyExtractionWebpackPlugin = require('@wordpress/dependency-extraction-webpack-plugin');
const MiniCSSExtractPlugin = require('mini-css-extract-plugin');

/*
 * Built files carry the plugin version in their names instead of a `?ver=`
 * query string, so an update ships new filenames and nothing stale is served.
 *
 * The version is read from the `BLAKOL_CFW_VERSION` define in
 * `blakol-configurator.php`, the same value PHP enqueues with, so both sides
 * build the same filename. The transform matches
 * `Blakol\Configurator\Helpers\Assets::token()`: every `.` and `-` becomes `_`
 * (1.0.0-rc1 → v_1_0_0_rc1).
 */
function readPluginVersionToken() {
	const source = fs.readFileSync(
		path.resolve(__dirname, 'blakol-configurator.php'),
		'utf8'
	);
	const match = source.match(
		/define\(\s*'BLAKOL_CFW_VERSION',\s*'([^']+)'\s*\)/
	);
	if (!match) {
		throw new Error(
			'webpack.config.js: could not read the BLAKOL_CFW_VERSION define from blakol-configurator.php'
		);
	}
	return 'v_' + match[1].replace(/[.-]/g, '_');
}

const VERSION_TOKEN = readPluginVersionToken();

/*
 * Writes the RTL twin of every emitted stylesheet, named after the actual
 * (versioned) CSS file with `-rtl` before `.css`. The stock RtlCssPlugin names
 * it from the chunk and would drop the version token, while WordPress derives
 * the RTL URL from the versioned file name (`wp_style_add_data( …, 'rtl',
 * 'replace' )`), so the two would not match.
 */
class VersionedRtlCssPlugin {
	apply(compiler) {
		compiler.hooks.compilation.tap(
			'VersionedRtlCssPlugin',
			(compilation) => {
				compilation.hooks.processAssets.tapAsync(
					{
						name: 'VersionedRtlCssPlugin',
						stage: compilation.PROCESS_ASSETS_STAGE_OPTIMIZE,
					},
					(assets, callback) => {
						Array.from(compilation.chunks).forEach((chunk) => {
							Array.from(chunk.files)
								.filter(
									(filename) =>
										path.extname(filename) === '.css'
								)
								.forEach((filename) => {
									const src =
										compilation.assets[filename].source();
									const dst = rtlcss.process(src);
									const dstFileName = filename.replace(
										/\.css$/,
										'-rtl.css'
									);
									compilation.assets[dstFileName] =
										new webpack.sources.RawSource(dst);
									chunk.files.add(dstFileName);
								});
						});
						callback();
					}
				);
			}
		);
	}
}

/*
 * These @wordpress packages are bundled instead of loaded as WordPress
 * scripts: WordPress doesn't register `wp-dataviews`, `wp-ui` or `wp-icons`,
 * so externalizing them would point at globals that don't exist at runtime.
 * Returning `undefined` from `requestToExternal` / `requestToHandle` bundles
 * the package; every other @wordpress import keeps the default handling.
 */
const BUNDLED_WORDPRESS_PACKAGES = new Set([
	'@wordpress/dataviews',
	'@wordpress/ui',
	'@wordpress/icons',
]);

const plugins = (defaultConfig.plugins || []).map((plugin) => {
	if (plugin instanceof DependencyExtractionWebpackPlugin) {
		return new DependencyExtractionWebpackPlugin({
			injectPolyfill: false,
			requestToExternal(request) {
				if (BUNDLED_WORDPRESS_PACKAGES.has(request)) {
					return undefined;
				}
			},
			requestToHandle(request) {
				if (BUNDLED_WORDPRESS_PACKAGES.has(request)) {
					return undefined;
				}
			},
		});
	}
	// Version the extracted CSS like the JS. `[name]` already includes the
	// `<area>/build/` folder and the `style-` prefix of split-out style chunks.
	if (plugin instanceof MiniCSSExtractPlugin) {
		return new MiniCSSExtractPlugin({
			filename: `[name].${VERSION_TOKEN}.css`,
			chunkFilename: `[name].${VERSION_TOKEN}.css`,
		});
	}
	// Swap the stock RtlCssPlugin for the versioned one above. Matched by
	// constructor name because the class isn't exported.
	if (
		plugin &&
		plugin.constructor &&
		plugin.constructor.name === 'RtlCssPlugin'
	) {
		return new VersionedRtlCssPlugin();
	}
	return plugin;
});

module.exports = {
	...defaultConfig,

	entry: {
		'admin/build/builder': path.resolve(
			__dirname,
			'assets/admin/src/builder/index.tsx'
		),
		'admin/build/product-metabox': path.resolve(
			__dirname,
			'assets/admin/src/product-metabox/index.tsx'
		),
		// Configurator Settings screen, loaded only on its own admin page.
		'admin/build/settings': path.resolve(
			__dirname,
			'assets/admin/src/settings/index.tsx'
		),
		'frontend/build/frontend': path.resolve(
			__dirname,
			'assets/frontend/src/index.js'
		),
		// Cart and checkout only: the "Customized" badge and the details view.
		'frontend/build/cart-view': path.resolve(
			__dirname,
			'assets/frontend/src/cartView.js'
		),
		// CSS-only entries: the JS file just imports a stylesheet, which
		// MiniCssExtractPlugin emits next to it (with its RTL twin).
		'frontend/build/layout': path.resolve(
			__dirname,
			'assets/frontend/src/layout.js'
		),
		'frontend/build/notice': path.resolve(
			__dirname,
			'assets/frontend/src/notice.js'
		),
	},

	output: {
		...defaultConfig.output,
		path: path.resolve(__dirname, 'assets'),
		// The `.asset.php` sidecar takes this name too; PHP builds the same
		// name from BLAKOL_CFW_VERSION to read the dependencies.
		filename: `[name].${VERSION_TOKEN}.js`,
		// Async chunks of the frontend entry. The runtime public path points at
		// `assets/`, so the `frontend/build/` segment belongs here only.
		chunkFilename: `frontend/build/[name].${VERSION_TOKEN}.js`,
		// The sources sit next to the build folders under assets/, so webpack
		// must not clean the output path.
		clean: false,
	},

	plugins,
};
