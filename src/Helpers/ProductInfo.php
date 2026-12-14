<?php
/**
 * Product data for the Modal template's `{{product.*}}` placeholders, and the
 * product and variation prices FORMs are priced from.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
defined( 'ABSPATH' ) || exit;
final class ProductInfo {
	public static function price( int $product_id ): float {
		$product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
		if ( ! $product instanceof \WC_Product ) {
			return 0.0;
		}
		$price = $product->get_price();
		return '' === $price || null === $price ? 0.0 : (float) $price;
	}
	public static function line_price( int $product_id, int $variation_id = 0 ): float {
		if ( $variation_id > 0 && function_exists( 'wc_get_product' ) ) {
			$variation = wc_get_product( $variation_id );
			if ( $variation instanceof \WC_Product ) {
				$price = $variation->get_price();
				if ( '' !== $price && null !== $price ) {
					return (float) $price;
				}
			}
		}
		return self::price( $product_id );
	}
	public static function variation_prices( int $product_id ): array {
		$product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
		if ( ! $product instanceof \WC_Product || ! method_exists( $product, 'get_variation_prices' ) ) {
			return array();
		}
		$table = $product->get_variation_prices( false );
		$out   = array();
		foreach ( (array) ( $table['price'] ?? array() ) as $variation_id => $price ) {
			if ( '' === $price || null === $price ) {
				continue;
			}
			$out[ (int) $variation_id ] = (float) $price;
		}
		return $out;
	}
	public static function info( int $product_id, int $variation_id = 0 ): array {
		$product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
		if ( ! $product instanceof \WC_Product ) {
			return array(
				'name'      => '',
				'thumbnail' => '',
				'price'     => '',
			);
		}
		$thumbnail = '';
		$image_id  = (int) $product->get_image_id();
		if ( $image_id > 0 && function_exists( 'wp_get_attachment_image_url' ) ) {
			$thumbnail = (string) wp_get_attachment_image_url( $image_id, 'woocommerce_thumbnail' );
		}
		if ( '' === $thumbnail && function_exists( 'wc_placeholder_img_src' ) ) {
			$thumbnail = (string) wc_placeholder_img_src( 'woocommerce_thumbnail' );
		}
		$price = self::line_price( $product_id, $variation_id );
		return array(
			'name'      => (string) $product->get_name(),
			'thumbnail' => $thumbnail,
			'price'     => function_exists( 'wc_price' )
				? html_entity_decode( wp_strip_all_tags( wc_price( $price ) ), ENT_QUOTES, 'UTF-8' )
				: (string) $price,
		);
	}
}
