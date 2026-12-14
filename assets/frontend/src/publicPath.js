/**
 * Chunks load from wherever the plugin is installed, so the public path is
 * set at runtime from `window.blakolCfwPublicPath`, which every enqueue path
 * inlines (on the cart it comes with `cartEditBoot`, as the cart has no
 * `blakolCfwBoot`). Each entry imports this module first, before any
 * `import()`.
 */
if (
	typeof window !== 'undefined' &&
	typeof window.blakolCfwPublicPath === 'string' &&
	'' !== window.blakolCfwPublicPath
) {
	// eslint-disable-next-line no-undef, camelcase
	__webpack_public_path__ = window.blakolCfwPublicPath;
}
