<?php
/**
 * WPML and WooCommerce Multilingual support.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class WpmlIntegration {
	private StringRegistrar $registrar;
	public function __construct( StringRegistrar $registrar ) {
		$this->registrar = $registrar;
	}
	public function register(): void {
		add_action( 'blakol_cfw_form_saved', array( $this, 'register_form_via_action' ), 10, 1 );
		add_filter(
			'blakol_cfw_resolver_fallback_product_id',
			array( $this, 'wcml_fallback_product_id' ),
			10,
			2
		);
	}
	public function register_form_via_action( int $form_id ): void {
		$this->registrar->register_form( $form_id );
	}
	public function wcml_fallback_product_id( $current, $product_id ): int {
		$current    = (int) $current;
		$product_id = (int) $product_id;
		if ( $product_id < 1 ) {
			return $current;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- third-party (WPML) filter name; we are the caller, not the owner.
		$original = (int) apply_filters( 'wpml_object_id', $product_id, 'product', true );
		if ( $original > 0 && $original !== $product_id ) {
			return $original;
		}
		return $current;
	}
}
