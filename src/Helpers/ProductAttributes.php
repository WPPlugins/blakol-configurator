<?php
/**
 * A product's static attribute values for the `__attribute_<slug>__`
 * condition source.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
defined( 'ABSPATH' ) || exit;
final class ProductAttributes {
	public static function for_product( int $product_id ): array {
		if ( $product_id <= 0 || ! function_exists( 'wc_get_product' ) ) {
			return array();
		}
		$product = wc_get_product( $product_id );
		if ( ! $product instanceof \WC_Product ) {
			return array();
		}
		$out = array();
		foreach ( $product->get_attributes() as $key => $attribute ) {
			if ( ! $attribute instanceof \WC_Product_Attribute ) {
				continue;
			}
			if ( $attribute->get_variation() ) {
				continue;
			}
			$slug = (string) $key;
			if ( '' === $slug ) {
				continue;
			}
			$values = self::attribute_values( $product_id, $attribute );
			if ( empty( $values ) ) {
				continue;
			}
			$value = self::normalize_value( $values[0] );
			if ( '' === $value ) {
				continue;
			}
			$out[ $slug ] = $value;
		}
		return $out;
	}
	private static function attribute_values( int $product_id, \WC_Product_Attribute $attribute ): array {
		if ( $attribute->is_taxonomy() ) {
			if ( ! function_exists( 'wc_get_product_terms' ) ) {
				return array();
			}
			$slugs = wc_get_product_terms(
				$product_id,
				$attribute->get_name(),
				array( 'fields' => 'slugs' )
			);
			return is_array( $slugs ) ? array_values( array_map( 'strval', $slugs ) ) : array();
		}
		$options = $attribute->get_options();
		if ( ! is_array( $options ) ) {
			return array();
		}
		$out = array();
		foreach ( $options as $option ) {
			if ( is_scalar( $option ) ) {
				$out[] = (string) $option;
			}
		}
		return $out;
	}
	public static function normalize_value( $value ): string {
		$s = strtolower( (string) $value );
		$s = str_replace( '.', '-', $s );
		$s = (string) preg_replace( '/[^a-z0-9 _\-]/', '', $s );
		$s = (string) preg_replace( '/\s+/', '-', $s );
		$s = (string) preg_replace( '/-+/', '-', $s );
		return trim( $s, '-' );
	}
}
