<?php
/**
 * Finds the frontend `{{placeholder}}` templates for a surface.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
defined( 'ABSPATH' ) || exit;
final class TemplateLocator {
	private const THEME_BASE = 'blakol-configurator';
	public const DEFAULT_KEY = 'default';
	private static array $lists = array();
	private static array $strings = array();
	public static function list( string $surface ): array {
		if ( isset( self::$lists[ $surface ] ) ) {
			return self::$lists[ $surface ];
		}
		$map = self::scan( self::plugin_dir( $surface ) );
		foreach ( self::theme_dirs( $surface ) as $dir ) {
			foreach ( self::scan( $dir ) as $key => $label ) {
				$map[ $key ] = $label;
			}
		}
		if ( ! isset( $map[ self::DEFAULT_KEY ] ) ) {
			$map = array( self::DEFAULT_KEY => __( 'Default', 'blakol-configurator' ) ) + $map;
		}
		foreach ( self::broken( $surface ) as $bad ) {
			if ( isset( $map[ $bad['key'] ] ) ) {
				$map[ $bad['key'] ] = sprintf(
					/* translators: 1: template name, 2: the missing slot(s), e.g. "fields" */
					__( '%1$s (the theme’s file has no "%2$s" slot, so the plugin’s own is used)', 'blakol-configurator' ),
					$map[ $bad['key'] ],
					implode( '", "', $bad['missing'] )
				);
			}
		}
		$list = array(
			array(
				'key'   => self::DEFAULT_KEY,
				'label' => (string) $map[ self::DEFAULT_KEY ],
			),
		);
		unset( $map[ self::DEFAULT_KEY ] );
		foreach ( $map as $key => $label ) {
			$list[] = array(
				'key'   => (string) $key,
				'label' => (string) $label,
			);
		}
		$filtered                = apply_filters( "blakol_cfw_{$surface}_templates", $list, $surface );
		self::$lists[ $surface ] = is_array( $filtered ) ? array_values( $filtered ) : $list;
		return self::$lists[ $surface ];
	}
	public static function locate( string $key, string $surface ): string {
		$key  = self::clean_key( $key );
		$rel  = self::THEME_BASE . '/' . $surface . '/' . $key . '.html';
		$path = function_exists( 'locate_template' ) ? (string) locate_template( array( $rel ) ) : '';
		if ( '' === $path ) {
			$candidate = self::plugin_dir( $surface ) . $key . '.html';
			if ( is_readable( $candidate ) ) {
				$path = $candidate;
			}
		}
		return (string) apply_filters( 'blakol_cfw_locate_template', $path, $key, $surface );
	}
	public static function template_string( string $key, string $surface ): string {
		$key = self::clean_key( $key );
		if ( '' === $key ) {
			$key = self::DEFAULT_KEY;
		}
		if ( isset( self::$strings[ $surface ][ $key ] ) ) {
			return self::$strings[ $surface ][ $key ];
		}
		$path = self::locate( $key, $surface );
		if ( '' === $path ) {
			if ( self::DEFAULT_KEY === $key ) {
				self::$strings[ $surface ][ $key ] = '';
				return '';
			}
			$fallback                          = self::template_string( self::DEFAULT_KEY, $surface );
			self::$strings[ $surface ][ $key ] = $fallback;
			return $fallback;
		}
		$html = self::read( $path );
		if ( ! self::is_shipped( $path, $surface ) && array() !== self::missing_slots( $html, $surface ) ) {
			$html = self::shipped( $key, $surface );
		}
		self::$strings[ $surface ][ $key ] = $html;
		return $html;
	}
	public static function missing_slots( string $html, string $surface ): array {
		$missing = array();
		foreach ( self::required_slots( $surface ) as $slot ) {
			$pattern = '/data-blakol-cfw-slot\s*=\s*(["\'])' . preg_quote( $slot, '/' ) . '\1/';
			if ( ! preg_match( $pattern, $html ) ) {
				$missing[] = $slot;
			}
		}
		return $missing;
	}
	public static function broken( string $surface ): array {
		if ( array() === self::required_slots( $surface ) ) {
			return array();
		}
		$keys = array_keys( self::scan( self::plugin_dir( $surface ) ) );
		foreach ( self::theme_dirs( $surface ) as $dir ) {
			$keys = array_merge( $keys, array_keys( self::scan( $dir ) ) );
		}
		$out = array();
		foreach ( array_unique( $keys ) as $key ) {
			$path = self::locate( (string) $key, $surface );
			if ( '' === $path || self::is_shipped( $path, $surface ) ) {
				continue;
			}
			$missing = self::missing_slots( self::read( $path ), $surface );
			if ( array() !== $missing ) {
				$out[] = array(
					'key'     => (string) $key,
					'path'    => $path,
					'missing' => $missing,
				);
			}
		}
		return $out;
	}
	public static function reset(): void {
		self::$lists   = array();
		self::$strings = array();
	}
	private static function required_slots( string $surface ): array {
		return array_values( array_filter( (array) apply_filters( 'blakol_cfw_template_required_slots', array(), $surface ), 'is_string' ) );
	}
	private static function read( string $path ): string {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- reading a plugin/theme-bundled local template file, not a remote URL.
		return '' !== $path && is_readable( $path ) ? (string) file_get_contents( $path ) : '';
	}
	private static function is_shipped( string $path, string $surface ): bool {
		$norm = static function ( string $p ): string {
			return strtolower( str_replace( '\\', '/', $p ) );
		};
		return 0 === strpos( $norm( $path ), $norm( self::plugin_dir( $surface ) ) );
	}
	private static function shipped( string $key, string $surface ): string {
		$own = self::plugin_dir( $surface ) . $key . '.html';
		if ( is_readable( $own ) ) {
			return self::read( $own );
		}
		return self::read( self::plugin_dir( $surface ) . self::DEFAULT_KEY . '.html' );
	}
	private static function plugin_dir( string $surface ): string {
		return BLAKOL_CFW_PLUGIN_DIR . 'templates/frontend/' . $surface . '/';
	}
	private static function theme_dirs( string $surface ): array {
		$dirs = array();
		if ( function_exists( 'get_stylesheet_directory' ) ) {
			$dirs[] = trailingslashit( get_stylesheet_directory() ) . self::THEME_BASE . '/' . $surface . '/';
		}
		if ( function_exists( 'get_template_directory' ) ) {
			$dirs[] = trailingslashit( get_template_directory() ) . self::THEME_BASE . '/' . $surface . '/';
		}
		return array_values( array_unique( $dirs ) );
	}
	private static function scan( string $dir ): array {
		if ( '' === $dir || ! is_dir( $dir ) ) {
			return array();
		}
		$files = glob( $dir . '*.html' );
		if ( ! is_array( $files ) ) {
			return array();
		}
		$out = array();
		foreach ( $files as $file ) {
			$key = self::clean_key( basename( (string) $file, '.html' ) );
			if ( '' === $key ) {
				continue;
			}
			$out[ $key ] = self::read_label( (string) $file, $key );
		}
		return $out;
	}
	private static function read_label( string $file, string $key ): string {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- reading a plugin/theme-bundled local template header, not a remote URL.
		$head = is_readable( $file ) ? (string) file_get_contents( $file, false, null, 0, 8192 ) : '';
		if ( '' !== $head && preg_match( '/Template Name:\s*(.+)$/mi', $head, $m ) ) {
			$label = trim( (string) preg_replace( '/-->.*$/s', '', $m[1] ) );
			if ( '' !== $label ) {
				return sanitize_text_field( $label );
			}
		}
		return ucwords( str_replace( array( '-', '_' ), ' ', $key ) );
	}
	private static function clean_key( string $key ): string {
		if ( function_exists( 'sanitize_key' ) ) {
			return sanitize_key( $key );
		}
		return strtolower( (string) preg_replace( '/[^a-z0-9_\-]/i', '', $key ) );
	}
}
