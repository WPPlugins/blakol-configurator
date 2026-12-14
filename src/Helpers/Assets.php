<?php
/**
 * Versioned file names for built assets: the version token, the asset URL
 * and the dependency list from the build's `.asset.php` file.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
defined( 'ABSPATH' ) || exit;
final class Assets {
	public static function token(): string {
		return 'v_' . str_replace( array( '.', '-' ), '_', BLAKOL_CFW_VERSION );
	}
	public static function built_url( string $plugin_file, string $rel_no_ext, string $ext ): string {
		return plugins_url(
			$rel_no_ext . '.' . self::token() . '.' . $ext,
			$plugin_file
		);
	}
	public static function built_path( string $plugin_file, string $rel_no_ext, string $ext ): string {
		return plugin_dir_path( $plugin_file )
			. $rel_no_ext . '.' . self::token() . '.' . $ext;
	}
	public static function deps( string $plugin_file, string $rel_no_ext ): array {
		$asset_php = self::built_path( $plugin_file, $rel_no_ext, 'asset.php' );
		if ( ! file_exists( $asset_php ) ) {
			return array();
		}
		$asset = require $asset_php;
		if ( ! is_array( $asset ) || ! isset( $asset['dependencies'] ) || ! is_array( $asset['dependencies'] ) ) {
			return array();
		}
		return $asset['dependencies'];
	}
}
