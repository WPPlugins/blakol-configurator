<?php
/**
 * Polylang support for FORM strings and translated products.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class PolylangIntegration {
	private const STRINGS_SCREEN = 'mlang_strings';
	private StringRegistrar $strings;
	public function __construct( StringRegistrar $strings ) {
		$this->strings = $strings;
	}
	public function register(): void {
		if ( ! self::is_active() ) {
			return;
		}
		add_action( 'admin_init', array( $this, 'register_on_strings_screen' ) );
		add_action( 'wpml_register_single_string', array( $this, 'register_string' ), 10, 3 );
		add_filter( 'wpml_translate_single_string', array( $this, 'translate_string' ), 10, 3 );
		add_filter(
			'blakol_cfw_resolver_fallback_product_id',
			array( $this, 'fallback_product_id' ),
			10,
			2
		);
	}
	public static function is_active(): bool {
		return function_exists( 'pll_register_string' ) || function_exists( 'pll_current_language' );
	}
	public function register_on_strings_screen(): void {
		global $plugin_page;
		$page = is_string( $plugin_page ) ? $plugin_page : '';
		if ( self::STRINGS_SCREEN !== $page || ! function_exists( 'pll_register_string' ) ) {
			return;
		}
		foreach ( $this->strings->strings_for_all_forms() as $name => $value ) {
			$multiline = false !== strpos( $value, "\n" );
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- pll_register_string is Polylang's public API.
			\pll_register_string( (string) $name, $value, TranslationContext::DOMAIN, $multiline );
		}
	}
	public function register_string( $context, $name, $value ): void {
		if ( ! function_exists( 'pll_register_string' ) ) {
			return;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- pll_register_string is Polylang's public API.
		\pll_register_string( (string) $name, (string) $value, (string) $context );
	}
	public function translate_string( $text, $context, $name ) {
		unset( $context, $name );
		if ( ! function_exists( 'pll__' ) ) {
			return $text;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- pll__ is Polylang's public API.
		return (string) \pll__( (string) $text );
	}
	public function fallback_product_id( $current, $product_id ): int {
		$current    = (int) $current;
		$product_id = (int) $product_id;
		if ( $product_id < 1 ) {
			return $current;
		}
		if ( ! function_exists( 'pll_default_language' ) || ! function_exists( 'pll_get_post' ) ) {
			return $current;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- pll_default_language is Polylang's public API.
		$default_lang = \pll_default_language();
		if ( '' === (string) $default_lang ) {
			return $current;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- pll_get_post is Polylang's public API.
		$source_id = \pll_get_post( $product_id, $default_lang );
		if ( false !== $source_id && (int) $source_id > 0 && (int) $source_id !== $product_id ) {
			return (int) $source_id;
		}
		return $current;
	}
}
