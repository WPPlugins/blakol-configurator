<?php
/**
 * Decides which of a FORM's fields count for a given set of answers.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\ConditionalLogic\Engine as ConditionalLogicEngine;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Helpers\ProductAttributes;
defined( 'ABSPATH' ) || exit;
final class ActiveFields {
	private ConditionalLogicEngine $conditions;
	public function __construct( ConditionalLogicEngine $conditions ) {
		$this->conditions = $conditions;
	}
	public function resolve( int $form_id, array $fields, array $values, array $context ): array {
		$visible  = $this->conditions->visible_fields( $fields, $values, $context );
		$inactive = $this->inactive_field_keys( $form_id, $fields, $values, $context );
		if ( empty( $inactive ) ) {
			return $visible;
		}
		return array_values(
			array_filter(
				$visible,
				static function ( $field ) use ( $inactive ) {
					return ! isset( $inactive[ $field->field_key() ] );
				}
			)
		);
	}
	public function inactive_field_keys( int $form_id, array $fields, array $values, array $context ): array {
		$inactive = apply_filters( 'blakol_cfw_inactive_field_keys', [], $form_id, $fields, $values, $context );
		return is_array( $inactive ) ? $inactive : [];
	}
	public static function context_for_cart_item( array $cart_item ): array {
		return self::context(
			isset( $cart_item['product_id'] ) ? (int) $cart_item['product_id'] : 0,
			isset( $cart_item['variation_id'] ) ? (int) $cart_item['variation_id'] : 0,
			self::variation_attributes( $cart_item )
		);
	}
	public static function context( int $product_id, int $variation_id, array $variation_attributes ): array {
		return self::filtered_context(
			[
				'variation_id' => $variation_id,
				'attributes'   => array_merge(
					ProductAttributes::for_product( $product_id ),
					$variation_attributes
				),
			],
			$product_id
		);
	}
	public static function filtered_context( array $context, int $product_id ): array {
		return (array) apply_filters( 'blakol_cfw_condition_context', $context, $product_id );
	}
	public static function variation_attributes( array $cart_item ): array {
		$attrs     = [];
		$variation = isset( $cart_item['variation'] ) && is_array( $cart_item['variation'] )
			? $cart_item['variation']
			: [];
		foreach ( $variation as $raw_key => $raw_value ) {
			$key = (string) $raw_key;
			if ( 0 !== strpos( $key, 'attribute_' ) || is_array( $raw_value ) ) {
				continue;
			}
			$slug = substr( $key, strlen( 'attribute_' ) );
			if ( '' === $slug ) {
				continue;
			}
			$attrs[ $slug ] = ProductAttributes::normalize_value( (string) $raw_value );
		}
		return $attrs;
	}
}
